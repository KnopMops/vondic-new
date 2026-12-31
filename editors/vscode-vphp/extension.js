const vscode = require("vscode");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

class VphpLspClient {
  constructor(output, diagnostics) {
    this.output = output;
    this.diagnostics = diagnostics;
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = Buffer.alloc(0);
    this.ready = false;
  }

  resolveCompilerPath() {
    const cfg = vscode.workspace.getConfiguration("vphp");
    const configured = cfg.get("compilerPath", "vphpc");
    if (configured && configured !== "vphpc") return configured;
    const folders = vscode.workspace.workspaceFolders || [];
    for (const f of folders) {
      for (const cand of ["vphpc.exe", "vphpc", "vphp/compiler/target/release/vphpc.exe", "vphp/compiler/target/release/vphpc"]) {
        const full = path.join(f.uri.fsPath, cand);
        if (fs.existsSync(full)) return full;
      }
    }
    return configured || "vphpc";
  }

  async start() {
    this.stop();
    const bin = this.resolveCompilerPath();
    this.output.appendLine(`[vphp-lsp] Starting: ${bin} lsp`);
    try {
      this.proc = spawn(bin, ["lsp"], { stdio: ["pipe", "pipe", "pipe"] });
    } catch (err) {
      this.output.appendLine(`[vphp-lsp] Spawn failed: ${err.message}`);
      return;
    }

    this.proc.stdout.on("data", (chunk) => this.onData(chunk));
    this.proc.stderr.on("data", (chunk) => this.output.append(chunk.toString("utf8")));
    this.proc.on("exit", (code) => {
      this.output.appendLine(`[vphp-lsp] Exited with code ${code}`);
      this.ready = false;
      this.proc = null;
      for (const [, rejecter] of this.pending) rejecter.resolve(null);
      this.pending.clear();
    });

    const rootUri = vscode.workspace.workspaceFolders?.[0]?.uri?.toString() || null;
    const init = await this.request("initialize", {
      processId: process.pid,
      rootUri,
      capabilities: {},
    });
    if (init) {
      this.notify("initialized", {});
      this.ready = true;
      this.output.appendLine(`[vphp-lsp] Connected to ${init.serverInfo?.name || "vphpc-lsp"} v${init.serverInfo?.version || ""}`);
      for (const doc of vscode.workspace.textDocuments) {
        if (doc.languageId === "php") this.didOpen(doc);
      }
    }
  }

  stop() {
    if (this.proc) {
      try {
        this.notify("exit", {});
        this.proc.kill();
      } catch (_) {}
      this.proc = null;
    }
    this.ready = false;
    this.buffer = Buffer.alloc(0);
  }

  sendRaw(obj) {
    if (!this.proc || !this.proc.stdin.writable) return;
    const json = JSON.stringify(obj);
    const bytes = Buffer.byteLength(json, "utf8");
    this.proc.stdin.write(`Content-Length: ${bytes}\r\n\r\n${json}`, "utf8");
  }

  notify(method, params) {
    this.sendRaw({ jsonrpc: "2.0", method, params });
  }

  request(method, params) {
    if (!this.proc) return Promise.resolve(null);
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          resolve(null);
        }
      }, 3000);
      this.pending.set(id, { resolve, timer });
      this.sendRaw({ jsonrpc: "2.0", id, method, params });
    });
  }

  onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (true) {
      const headerEnd = this.buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) return;
      const headerStr = this.buffer.slice(0, headerEnd).toString("ascii");
      const m = /Content-Length:\s*(\d+)/i.exec(headerStr);
      if (!m) {
        this.buffer = this.buffer.slice(headerEnd + 4);
        continue;
      }
      const len = parseInt(m[1], 10);
      const total = headerEnd + 4 + len;
      if (this.buffer.length < total) return;
      const bodyStr = this.buffer.slice(headerEnd + 4, total).toString("utf8");
      this.buffer = this.buffer.slice(total);
      try {
        this.handleMessage(JSON.parse(bodyStr));
      } catch (e) {
        this.output.appendLine(`[vphp-lsp] JSON parse error: ${e.message}`);
      }
    }
  }

  handleMessage(msg) {
    if (msg.id !== undefined && this.pending.has(msg.id)) {
      const entry = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      clearTimeout(entry.timer);
      entry.resolve(msg.result ?? null);
      return;
    }
    if (msg.method === "textDocument/publishDiagnostics" && msg.params?.uri) {
      const uri = vscode.Uri.parse(msg.params.uri);
      const list = (msg.params.diagnostics || []).map((d) => {
        const range = new vscode.Range(
          d.range.start.line,
          d.range.start.character,
          d.range.end.line,
          Math.max(d.range.end.character, d.range.start.character + 1)
        );
        const sev = d.severity === 2 ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error;
        const diag = new vscode.Diagnostic(range, d.message, sev);
        diag.source = d.source || "vphpc";
        return diag;
      });
      this.diagnostics.set(uri, list);
    }
  }

  didOpen(doc) {
    this.notify("textDocument/didOpen", {
      textDocument: {
        uri: doc.uri.toString(),
        languageId: doc.languageId,
        version: doc.version,
        text: doc.getText(),
      },
    });
  }

  didChange(doc) {
    this.notify("textDocument/didChange", {
      textDocument: { uri: doc.uri.toString(), version: doc.version },
      contentChanges: [{ text: doc.getText() }],
    });
  }

  didSave(doc) {
    this.notify("textDocument/didSave", {
      textDocument: { uri: doc.uri.toString() },
      text: doc.getText(),
    });
  }

  didClose(doc) {
    this.notify("textDocument/didClose", {
      textDocument: { uri: doc.uri.toString() },
    });
    this.diagnostics.delete(doc.uri);
  }
}

function runInTerminal(client, args) {
  const bin = client.resolveCompilerPath();
  const term = vscode.window.createTerminal("VPHP");
  term.show();
  term.sendText(`"${bin}" ${args}`);
}

function activate(context) {
  const output = vscode.window.createOutputChannel("VPHP Language Server");
  const diagnostics = vscode.languages.createDiagnosticCollection("vphp");
  const client = new VphpLspClient(output, diagnostics);

  const enableLsp = vscode.workspace.getConfiguration("vphp").get("enableLsp", true);
  if (enableLsp) client.start();

  const phpSelector = { language: "php", scheme: "file" };

  context.subscriptions.push(
    output,
    diagnostics,
    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (doc.languageId === "php" && client.ready) client.didOpen(doc);
    }),
    vscode.workspace.onDidChangeTextDocument((ev) => {
      if (ev.document.languageId === "php" && client.ready) client.didChange(ev.document);
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.languageId === "php" && client.ready) client.didSave(doc);
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      if (doc.languageId === "php") client.didClose(doc);
    }),
    vscode.languages.registerCompletionItemProvider(
      phpSelector,
      {
        async provideCompletionItems(doc, pos) {
          if (!client.ready) return [];
          const res = await client.request("textDocument/completion", {
            textDocument: { uri: doc.uri.toString() },
            position: { line: pos.line, character: pos.character },
          });
          const items = res?.items || [];
          return items.map((it) => {
            const ci = new vscode.CompletionItem(it.label, it.kind || vscode.CompletionItemKind.Function);
            if (it.detail) ci.detail = it.detail;
            if (it.documentation) ci.documentation = new vscode.MarkdownString(it.documentation);
            return ci;
          });
        },
      },
      "_",
      ":",
      ">"
    ),
    vscode.languages.registerHoverProvider(phpSelector, {
      async provideHover(doc, pos) {
        if (!client.ready) return null;
        const res = await client.request("textDocument/hover", {
          textDocument: { uri: doc.uri.toString() },
          position: { line: pos.line, character: pos.character },
        });
        if (!res?.contents?.value) return null;
        return new vscode.Hover(new vscode.MarkdownString(res.contents.value));
      },
    }),
    vscode.languages.registerDefinitionProvider(phpSelector, {
      async provideDefinition(doc, pos) {
        if (!client.ready) return null;
        const res = await client.request("textDocument/definition", {
          textDocument: { uri: doc.uri.toString() },
          position: { line: pos.line, character: pos.character },
        });
        if (!res?.uri || !res?.range) return null;
        return new vscode.Location(
          vscode.Uri.parse(res.uri),
          new vscode.Range(
            res.range.start.line,
            res.range.start.character,
            res.range.end.line,
            res.range.end.character
          )
        );
      },
    }),
    vscode.languages.registerDocumentSymbolProvider(phpSelector, {
      async provideDocumentSymbols(doc) {
        if (!client.ready) return [];
        const res = await client.request("textDocument/documentSymbol", {
          textDocument: { uri: doc.uri.toString() },
        });
        if (!Array.isArray(res)) return [];
        return res.map((s) => {
          const r = new vscode.Range(s.range.start.line, s.range.start.character, s.range.end.line, s.range.end.character);
          const sr = new vscode.Range(
            s.selectionRange.start.line,
            s.selectionRange.start.character,
            s.selectionRange.end.line,
            s.selectionRange.end.character
          );
          return new vscode.DocumentSymbol(s.name, s.detail || "", s.kind || vscode.SymbolKind.Function, r, sr);
        });
      },
    }),
    vscode.languages.registerDocumentFormattingEditProvider(phpSelector, {
      async provideDocumentFormattingEdits(doc) {
        if (!client.ready) return [];
        const res = await client.request("textDocument/formatting", {
          textDocument: { uri: doc.uri.toString() },
          options: { tabSize: 4, insertSpaces: true },
        });
        if (!Array.isArray(res)) return [];
        return res.map((e) =>
          vscode.TextEdit.replace(
            new vscode.Range(e.range.start.line, e.range.start.character, e.range.end.line, e.range.end.character),
            e.newText
          )
        );
      },
    }),
    vscode.commands.registerCommand("vphp.check", () => runInTerminal(client, "check")),
    vscode.commands.registerCommand("vphp.buildProd", () => runInTerminal(client, "build --prod")),
    vscode.commands.registerCommand("vphp.runTests", () => runInTerminal(client, "test")),
    vscode.commands.registerCommand("vphp.restartLsp", () => client.start())
  );

  context.subscriptions.push({ dispose: () => client.stop() });
}

function deactivate() {}

module.exports = { activate, deactivate };
