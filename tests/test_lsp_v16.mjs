import { spawn } from "child_process";
import assert from "assert";

const bin = process.argv[2] || "vphpc.exe";
const proc = spawn(bin, ["lsp"], { stdio: ["pipe", "pipe", "pipe"] });

let buf = Buffer.alloc(0);
const queue = [];
const waiters = [];

proc.stdout.on("data", (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  while (true) {
    const sep = buf.indexOf("\r\n\r\n");
    if (sep === -1) break;
    const hdr = buf.slice(0, sep).toString("ascii");
    const m = /Content-Length:\s*(\d+)/i.exec(hdr);
    if (!m) break;
    const len = parseInt(m[1], 10);
    if (buf.length < sep + 4 + len) break;
    const body = buf.slice(sep + 4, sep + 4 + len).toString("utf8");
    buf = buf.slice(sep + 4 + len);
    const msg = JSON.parse(body);
    if (waiters.length > 0) waiters.shift()(msg);
    else queue.push(msg);
  }
});

function send(obj) {
  const s = JSON.stringify(obj);
  const b = Buffer.byteLength(s, "utf8");
  proc.stdin.write(`Content-Length: ${b}\r\n\r\n${s}`, "utf8");
}

function recv() {
  if (queue.length > 0) return Promise.resolve(queue.shift());
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("LSP response timeout")), 5000);
    waiters.push((m) => {
      clearTimeout(t);
      resolve(m);
    });
  });
}

async function run() {
  // 1. initialize
  send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { rootUri: null } });
  const initRes = await recv();
  assert.strictEqual(initRes.id, 1);
  assert.strictEqual(initRes.result.serverInfo.name, "vphpc-lsp");
  assert.strictEqual(initRes.result.capabilities.hoverProvider, true);
  assert.strictEqual(initRes.result.capabilities.definitionProvider, true);
  console.log(`  [PASS] lsp_initialize (v${initRes.result.serverInfo.version})`);

  send({ jsonrpc: "2.0", method: "initialized", params: {} });

  const uri = "file:///test_lsp.php";
  // 2. didOpen with intentional syntax error -> expect diagnostic
  send({
    jsonrpc: "2.0",
    method: "textDocument/didOpen",
    params: { textDocument: { uri, languageId: "php", version: 1, text: "<?php\nfunction broken( {\n" } },
  });
  const diagErr = await recv();
  assert.strictEqual(diagErr.method, "textDocument/publishDiagnostics");
  assert.ok(diagErr.params.diagnostics.length >= 1);
  console.log(`  [PASS] lsp_diagnostics_on_error (${diagErr.params.diagnostics[0].message})`);

  // 3. didChange with valid PHP 8.x code -> expect 0 diagnostics
  const validPhp = [
    "<?php",
    "declare(strict_types=1);",
    "enum Role: string {",
    'case Admin = "admin";',
    "}",
    "function greet(string $name): string {",
    '$db = pdo_connect("sqlite::memory:");',
    "return $name;",
    "}",
    'echo greet("VPHP");',
    "",
  ].join("\n");
  send({
    jsonrpc: "2.0",
    method: "textDocument/didChange",
    params: { textDocument: { uri, version: 2 }, contentChanges: [{ text: validPhp }] },
  });
  const diagOk = await recv();
  assert.strictEqual(diagOk.method, "textDocument/publishDiagnostics");
  assert.strictEqual(diagOk.params.diagnostics.length, 0);
  console.log("  [PASS] lsp_diagnostics_cleared_on_valid_code");

  // 4. completion
  send({
    jsonrpc: "2.0",
    id: 2,
    method: "textDocument/completion",
    params: { textDocument: { uri }, position: { line: 6, character: 10 } },
  });
  const comp = await recv();
  const labels = new Set(comp.result.items.map((i) => i.label));
  for (const exp of ["pdo_connect", "redis_set", "gzip_compress", "metrics_inc", "greet", "Role", "match"]) {
    assert.ok(labels.has(exp), `Missing completion: ${exp}`);
  }
  console.log(`  [PASS] lsp_completion (${labels.size} items indexed)`);

  // 5. hover on pdo_connect
  send({
    jsonrpc: "2.0",
    id: 3,
    method: "textDocument/hover",
    params: { textDocument: { uri }, position: { line: 6, character: 10 } },
  });
  const hov = await recv();
  assert.ok(hov.result.contents.value.includes("pdo_connect"));
  console.log("  [PASS] lsp_hover_builtin_signature");

  // 6. go-to-definition on greet() call at line 9
  send({
    jsonrpc: "2.0",
    id: 4,
    method: "textDocument/definition",
    params: { textDocument: { uri }, position: { line: 9, character: 7 } },
  });
  const defn = await recv();
  assert.strictEqual(defn.result.range.start.line, 5);
  console.log("  [PASS] lsp_goto_definition (line 6)");

  // 7. documentSymbol
  send({
    jsonrpc: "2.0",
    id: 5,
    method: "textDocument/documentSymbol",
    params: { textDocument: { uri } },
  });
  const syms = await recv();
  const symNames = syms.result.map((s) => s.name);
  assert.ok(symNames.includes("Role") && symNames.includes("greet"));
  console.log(`  [PASS] lsp_document_symbols (${symNames.join(", ")})`);

  // 8. formatting
  send({
    jsonrpc: "2.0",
    id: 6,
    method: "textDocument/formatting",
    params: { textDocument: { uri }, options: { tabSize: 4, insertSpaces: true } },
  });
  const fmt = await recv();
  assert.ok(fmt.result[0].newText.includes("    $db = pdo_connect"));
  console.log("  [PASS] lsp_document_formatting");

  // 9. shutdown + exit
  send({ jsonrpc: "2.0", id: 7, method: "shutdown", params: null });
  const shut = await recv();
  assert.strictEqual(shut.id, 7);
  send({ jsonrpc: "2.0", method: "exit", params: null });
  await new Promise((resolve) => proc.on("exit", resolve));
  console.log("  [PASS] lsp_shutdown_exit");
  console.log("Summary: 9 passed, 0 failed");
}

run().catch((e) => {
  console.error(e);
  proc.kill();
  process.exit(1);
});
