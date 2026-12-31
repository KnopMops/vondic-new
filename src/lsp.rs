use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Write};

use crate::{lexer, parser, typecheck};

const VPHP_STUBS_SRC: &str = include_str!("rt/vphp_stubs.php");

// =============================================================================
// Lightweight Zero-Dependency JSON Parser & Escaper for JSON-RPC 2.0 / LSP 3.17
// =============================================================================

#[allow(dead_code)]
#[derive(Debug, Clone)]
enum JVal {
    Null,
    Bool(bool),
    Num(i64),
    Str(String),
    Arr(Vec<JVal>),
    Obj(HashMap<String, JVal>),
}

impl JVal {
    fn as_str(&self) -> Option<&str> {
        match self {
            JVal::Str(s) => Some(s.as_str()),
            _ => None,
        }
    }
    fn as_i64(&self) -> Option<i64> {
        match self {
            JVal::Num(n) => Some(*n),
            _ => None,
        }
    }
    fn get(&self, key: &str) -> Option<&JVal> {
        match self {
            JVal::Obj(m) => m.get(key),
            _ => None,
        }
    }
    fn as_arr(&self) -> Option<&[JVal]> {
        match self {
            JVal::Arr(v) => Some(v.as_slice()),
            _ => None,
        }
    }
}

struct JParser<'a> {
    b: &'a [u8],
    i: usize,
}

impl<'a> JParser<'a> {
    fn new(s: &'a str) -> Self {
        Self { b: s.as_bytes(), i: 0 }
    }
    fn skip_ws(&mut self) {
        while self.i < self.b.len() && matches!(self.b[self.i], b' ' | b'\t' | b'\r' | b'\n') {
            self.i += 1;
        }
    }
    fn parse(&mut self) -> Option<JVal> {
        self.skip_ws();
        if self.i >= self.b.len() {
            return None;
        }
        match self.b[self.i] {
            b'"' => self.parse_str().map(JVal::Str),
            b'{' => self.parse_obj(),
            b'[' => self.parse_arr(),
            b't' => {
                if self.b[self.i..].starts_with(b"true") {
                    self.i += 4;
                    Some(JVal::Bool(true))
                } else {
                    None
                }
            }
            b'f' => {
                if self.b[self.i..].starts_with(b"false") {
                    self.i += 5;
                    Some(JVal::Bool(false))
                } else {
                    None
                }
            }
            b'n' => {
                if self.b[self.i..].starts_with(b"null") {
                    self.i += 4;
                    Some(JVal::Null)
                } else {
                    None
                }
            }
            b'-' | b'0'..=b'9' => self.parse_num(),
            _ => None,
        }
    }
    fn parse_str(&mut self) -> Option<String> {
        if self.b.get(self.i) != Some(&b'"') {
            return None;
        }
        self.i += 1;
        let mut out = String::new();
        while self.i < self.b.len() {
            let c = self.b[self.i];
            self.i += 1;
            if c == b'"' {
                return Some(out);
            }
            if c == b'\\' {
                if self.i >= self.b.len() {
                    return None;
                }
                let esc = self.b[self.i];
                self.i += 1;
                match esc {
                    b'"' => out.push('"'),
                    b'\\' => out.push('\\'),
                    b'/' => out.push('/'),
                    b'b' => out.push('\u{0008}'),
                    b'f' => out.push('\u{000C}'),
                    b'n' => out.push('\n'),
                    b'r' => out.push('\r'),
                    b't' => out.push('\t'),
                    b'u' if self.i + 4 <= self.b.len() => {
                        let hex = std::str::from_utf8(&self.b[self.i..self.i + 4]).ok()?;
                        self.i += 4;
                        if let Ok(code) = u32::from_str_radix(hex, 16) {
                            if let Some(ch) = char::from_u32(code) {
                                out.push(ch);
                            }
                        }
                    }
                    other => out.push(other as char),
                }
            } else if c < 0x80 {
                out.push(c as char);
            } else {
                // Multi-byte UTF-8 sequence
                let start = self.i - 1;
                let width = if (c & 0xE0) == 0xC0 {
                    2
                } else if (c & 0xF0) == 0xE0 {
                    3
                } else {
                    4
                };
                let end = (start + width).min(self.b.len());
                if let Ok(s) = std::str::from_utf8(&self.b[start..end]) {
                    out.push_str(s);
                }
                self.i = end;
            }
        }
        None
    }
    fn parse_num(&mut self) -> Option<JVal> {
        let start = self.i;
        if self.b[self.i] == b'-' {
            self.i += 1;
        }
        while self.i < self.b.len() && matches!(self.b[self.i], b'0'..=b'9' | b'.' | b'e' | b'E' | b'+' | b'-') {
            self.i += 1;
        }
        let s = std::str::from_utf8(&self.b[start..self.i]).ok()?;
        let n = s.parse::<i64>().unwrap_or_else(|_| s.parse::<f64>().unwrap_or(0.0) as i64);
        Some(JVal::Num(n))
    }
    fn parse_arr(&mut self) -> Option<JVal> {
        self.i += 1;
        let mut arr = Vec::new();
        loop {
            self.skip_ws();
            if self.b.get(self.i) == Some(&b']') {
                self.i += 1;
                return Some(JVal::Arr(arr));
            }
            arr.push(self.parse()?);
            self.skip_ws();
            if self.b.get(self.i) == Some(&b',') {
                self.i += 1;
            } else if self.b.get(self.i) == Some(&b']') {
                self.i += 1;
                return Some(JVal::Arr(arr));
            } else {
                return None;
            }
        }
    }
    fn parse_obj(&mut self) -> Option<JVal> {
        self.i += 1;
        let mut map = HashMap::new();
        loop {
            self.skip_ws();
            if self.b.get(self.i) == Some(&b'}') {
                self.i += 1;
                return Some(JVal::Obj(map));
            }
            let key = self.parse_str()?;
            self.skip_ws();
            if self.b.get(self.i) != Some(&b':') {
                return None;
            }
            self.i += 1;
            let val = self.parse()?;
            map.insert(key, val);
            self.skip_ws();
            if self.b.get(self.i) == Some(&b',') {
                self.i += 1;
            } else if self.b.get(self.i) == Some(&b'}') {
                self.i += 1;
                return Some(JVal::Obj(map));
            } else {
                return None;
            }
        }
    }
}

fn json_esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out
}

fn format_id_json(id: &JVal) -> String {
    match id {
        JVal::Num(n) => n.to_string(),
        JVal::Str(s) => format!("\"{}\"", json_esc(s)),
        _ => "null".into(),
    }
}

// =============================================================================
// Builtin Stubs & Document Symbol Indexer
// =============================================================================

#[derive(Clone)]
struct BuiltinInfo {
    name: String,
    signature: String,
    doc: String,
}

#[derive(Clone)]
struct DocSymbol {
    name: String,
    kind: u32, // LSP SymbolKind: 5=Class, 10=Enum, 11=Interface, 12=Function, 6=Method
    line: usize, // 0-based
    col: usize,  // 0-based
    detail: String,
}

fn load_builtin_catalog() -> Vec<BuiltinInfo> {
    let mut out = Vec::new();
    let mut section = String::from("VPHP Runtime Builtin");
    for line in VPHP_STUBS_SRC.lines() {
        let t = line.trim();
        if t.starts_with("// ---") {
            section = t.trim_start_matches("//").trim().trim_matches('-').trim().to_string();
            continue;
        }
        if let Some(rest) = t.strip_prefix("function ") {
            if let Some(paren) = rest.find('(') {
                let name = rest[..paren].trim().to_string();
                let sig_end = rest.find('{').unwrap_or(rest.len());
                let sig = format!("function {}", rest[..sig_end].trim());
                out.push(BuiltinInfo {
                    name,
                    signature: sig,
                    doc: section.clone(),
                });
            }
        }
    }
    out
}

fn scan_doc_symbols(text: &str) -> Vec<DocSymbol> {
    let mut syms = Vec::new();
    for (line_idx, raw_line) in text.lines().enumerate() {
        let t = raw_line.trim();
        let prefixes: &[(&str, u32)] = &[
            ("function ", 12),
            ("public function ", 6),
            ("private function ", 6),
            ("protected function ", 6),
            ("static function ", 6),
            ("public static function ", 6),
            ("class ", 5),
            ("abstract class ", 5),
            ("final class ", 5),
            ("readonly class ", 5),
            ("interface ", 11),
            ("trait ", 11),
            ("enum ", 10),
        ];
        for &(pref, kind) in prefixes {
            if let Some(after) = t.strip_prefix(pref) {
                let name: String = after
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
                    .collect();
                if !name.is_empty() {
                    let col = raw_line.find(&name).unwrap_or(0);
                    let detail = t.trim_end_matches('{').trim().to_string();
                    syms.push(DocSymbol {
                        name,
                        kind,
                        line: line_idx,
                        col,
                        detail,
                    });
                }
                break;
            }
        }
    }
    syms
}

fn word_at_position(text: &str, line: usize, character: usize) -> String {
    let Some(l) = text.lines().nth(line) else {
        return String::new();
    };
    let chars: Vec<char> = l.chars().collect();
    if chars.is_empty() {
        return String::new();
    }
    let mut idx = character.min(chars.len());
    if idx == chars.len() || (!chars[idx].is_ascii_alphanumeric() && chars[idx] != '_') {
        if idx > 0 && (chars[idx - 1].is_ascii_alphanumeric() || chars[idx - 1] == '_') {
            idx -= 1;
        } else {
            return String::new();
        }
    }
    let mut start = idx;
    while start > 0 && (chars[start - 1].is_ascii_alphanumeric() || chars[start - 1] == '_') {
        start -= 1;
    }
    let mut end = idx;
    while end + 1 < chars.len() && (chars[end + 1].is_ascii_alphanumeric() || chars[end + 1] == '_') {
        end += 1;
    }
    chars[start..=end].iter().collect()
}

fn diagnose_document(text: &str) -> Vec<(usize, usize, String)> {
    let cleaned = text.trim_start_matches('\u{FEFF}');
    let tokens = match lexer::tokenize(cleaned) {
        Ok(t) => t,
        Err(e) => {
            return vec![(
                e.line.saturating_sub(1),
                e.col.saturating_sub(1),
                format!("Lexer error: {}", e.message),
            )];
        }
    };
    let program = match parser::Parser::new(tokens).parse() {
        Ok(p) => p,
        Err(e) => {
            return vec![(
                e.line.saturating_sub(1),
                e.col.saturating_sub(1),
                format!("Parse error: {}", e.message),
            )];
        }
    };
    if let Err(err_msg) = typecheck::check_program(&program) {
        let mut out = Vec::new();
        for l in err_msg.lines().skip(1) {
            let msg = l.trim().trim_start_matches("- ").to_string();
            if !msg.is_empty() {
                out.push((0, 0, msg));
            }
        }
        if out.is_empty() {
            out.push((0, 0, err_msg));
        }
        return out;
    }
    Vec::new()
}

fn format_php_source(raw: &str) -> String {
    let raw = raw.trim_start_matches('\u{FEFF}');
    let mut out_lines: Vec<String> = Vec::new();
    let mut indent: usize = 0;
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            if out_lines.last().map(|l| !l.is_empty()).unwrap_or(false) {
                out_lines.push(String::new());
            }
            continue;
        }
        if trimmed.starts_with('}')
            || trimmed.starts_with("} else")
            || trimmed.starts_with("} catch")
            || trimmed.starts_with("} finally")
        {
            indent = indent.saturating_sub(1);
        }
        out_lines.push(format!("{}{}", "    ".repeat(indent), trimmed));
        let opens = trimmed.chars().filter(|&c| c == '{').count();
        let closes = trimmed.chars().filter(|&c| c == '}').count();
        if opens > closes {
            indent += opens - closes;
        } else if closes > opens && !trimmed.starts_with('}') {
            indent = indent.saturating_sub(closes - opens);
        }
    }
    out_lines.join("\n") + "\n"
}

// =============================================================================
// LSP Transport & Main Dispatch Loop
// =============================================================================

fn read_lsp_message<R: BufRead>(reader: &mut R) -> io::Result<Option<String>> {
    let mut content_len: Option<usize> = None;
    loop {
        let mut line = String::new();
        let n = reader.read_line(&mut line)?;
        if n == 0 {
            return Ok(None);
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some(val) = trimmed
            .strip_prefix("Content-Length:")
            .or_else(|| trimmed.strip_prefix("content-length:"))
        {
            content_len = val.trim().parse::<usize>().ok();
        }
    }
    let Some(len) = content_len else {
        return Ok(None);
    };
    let mut buf = vec![0u8; len];
    reader.read_exact(&mut buf)?;
    Ok(Some(String::from_utf8_lossy(&buf).to_string()))
}

fn send_lsp_message<W: Write>(writer: &mut W, json_body: &str) -> io::Result<()> {
    write!(writer, "Content-Length: {}\r\n\r\n{}", json_body.len(), json_body)?;
    writer.flush()
}

fn publish_diagnostics<W: Write>(writer: &mut W, uri: &str, text: &str) -> io::Result<()> {
    let diags = diagnose_document(text);
    let mut items = Vec::with_capacity(diags.len());
    for (line, col, msg) in diags {
        items.push(format!(
            "{{\"range\":{{\"start\":{{\"line\":{},\"character\":{}}},\"end\":{{\"line\":{},\"character\":{}}}}},\"severity\":1,\"source\":\"vphpc\",\"message\":\"{}\"}}",
            line,
            col,
            line,
            col + 1,
            json_esc(&msg)
        ));
    }
    let payload = format!(
        "{{\"jsonrpc\":\"2.0\",\"method\":\"textDocument/publishDiagnostics\",\"params\":{{\"uri\":\"{}\",\"diagnostics\":[{}]}}}}",
        json_esc(uri),
        items.join(",")
    );
    send_lsp_message(writer, &payload)
}

pub fn run_lsp_server(version: &str) -> Result<(), String> {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut reader = BufReader::new(stdin.lock());
    let mut writer = stdout.lock();

    let builtins = load_builtin_catalog();
    let builtin_map: HashMap<String, BuiltinInfo> = builtins
        .iter()
        .map(|b| (b.name.clone(), b.clone()))
        .collect();
    let mut docs: HashMap<String, String> = HashMap::new();
    let mut shutdown_called = false;

    let keywords = [
        "declare", "strict_types", "namespace", "use", "enum", "case", "match", "readonly",
        "class", "interface", "trait", "extends", "implements", "public", "private", "protected",
        "static", "function", "return", "try", "catch", "finally", "throw", "new", "foreach",
        "while", "for", "if", "elseif", "else", "switch", "break", "continue", "echo", "fn",
    ];

    while let Some(raw_msg) = read_lsp_message(&mut reader).map_err(|e| e.to_string())? {
        let Some(msg) = JParser::new(&raw_msg).parse() else {
            continue;
        };
        let method = msg.get("method").and_then(|v| v.as_str()).unwrap_or("");
        let id = msg.get("id");
        let params = msg.get("params");

        match method {
            "initialize" => {
                if let Some(req_id) = id {
                    let resp = format!(
                        "{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":{{\"capabilities\":{{\"textDocumentSync\":1,\"completionProvider\":{{\"triggerCharacters\":[\">\",\":\",\"_\"]}},\"hoverProvider\":true,\"definitionProvider\":true,\"documentSymbolProvider\":true,\"documentFormattingProvider\":true}},\"serverInfo\":{{\"name\":\"vphpc-lsp\",\"version\":\"{}\"}}}}}}",
                        format_id_json(req_id),
                        json_esc(version)
                    );
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
            "initialized" => {}
            "shutdown" => {
                shutdown_called = true;
                if let Some(req_id) = id {
                    let resp = format!("{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":null}}", format_id_json(req_id));
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
            "exit" => {
                if shutdown_called {
                    return Ok(());
                }
                return Ok(());
            }
            "textDocument/didOpen" => {
                if let Some(td) = params.and_then(|p| p.get("textDocument")) {
                    let uri = td.get("uri").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let text = td.get("text").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let _ = publish_diagnostics(&mut writer, &uri, &text);
                    docs.insert(uri, text);
                }
            }
            "textDocument/didChange" => {
                if let Some(p) = params {
                    let uri = p
                        .get("textDocument")
                        .and_then(|td| td.get("uri"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    if let Some(changes) = p.get("contentChanges").and_then(|c| c.as_arr()) {
                        if let Some(last) = changes.last() {
                            if let Some(text) = last.get("text").and_then(|v| v.as_str()) {
                                let t = text.to_string();
                                let _ = publish_diagnostics(&mut writer, &uri, &t);
                                docs.insert(uri, t);
                            }
                        }
                    }
                }
            }
            "textDocument/didSave" => {
                if let Some(p) = params {
                    let uri = p
                        .get("textDocument")
                        .and_then(|td| td.get("uri"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    if let Some(text) = p.get("text").and_then(|v| v.as_str()) {
                        let _ = publish_diagnostics(&mut writer, uri, text);
                        docs.insert(uri.to_string(), text.to_string());
                    } else if let Some(text) = docs.get(uri) {
                        let _ = publish_diagnostics(&mut writer, uri, text);
                    }
                }
            }
            "textDocument/didClose" => {
                if let Some(uri) = params
                    .and_then(|p| p.get("textDocument"))
                    .and_then(|td| td.get("uri"))
                    .and_then(|v| v.as_str())
                {
                    docs.remove(uri);
                }
            }
            "textDocument/completion" => {
                if let Some(req_id) = id {
                    let uri = params
                        .and_then(|p| p.get("textDocument"))
                        .and_then(|td| td.get("uri"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let mut items: Vec<String> = Vec::new();
                    for b in &builtins {
                        items.push(format!(
                            "{{\"label\":\"{}\",\"kind\":3,\"detail\":\"{}\",\"documentation\":\"{}\"}}",
                            json_esc(&b.name),
                            json_esc(&b.signature),
                            json_esc(&b.doc)
                        ));
                    }
                    if let Some(text) = docs.get(uri) {
                        for s in scan_doc_symbols(text) {
                            let ckind = match s.kind {
                                5 => 7,  // Class
                                10 => 13, // Enum
                                11 => 8,  // Interface
                                6 => 2,   // Method
                                _ => 3,   // Function
                            };
                            items.push(format!(
                                "{{\"label\":\"{}\",\"kind\":{},\"detail\":\"{}\"}}",
                                json_esc(&s.name),
                                ckind,
                                json_esc(&s.detail)
                            ));
                        }
                    }
                    for kw in keywords {
                        items.push(format!("{{\"label\":\"{}\",\"kind\":14}}", kw));
                    }
                    let resp = format!(
                        "{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":{{\"isIncomplete\":false,\"items\":[{}]}}}}",
                        format_id_json(req_id),
                        items.join(",")
                    );
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
            "textDocument/hover" => {
                if let Some(req_id) = id {
                    let uri = params
                        .and_then(|p| p.get("textDocument"))
                        .and_then(|td| td.get("uri"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let line = params
                        .and_then(|p| p.get("position"))
                        .and_then(|pos| pos.get("line"))
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0) as usize;
                    let ch = params
                        .and_then(|p| p.get("position"))
                        .and_then(|pos| pos.get("character"))
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0) as usize;

                    let mut hover_md: Option<String> = None;
                    if let Some(text) = docs.get(uri) {
                        let word = word_at_position(text, line, ch);
                        if !word.is_empty() {
                            if let Some(b) = builtin_map.get(&word) {
                                hover_md = Some(format!("```php\n{}\n```\n*{}*", b.signature, b.doc));
                            } else if let Some(sym) = scan_doc_symbols(text).into_iter().find(|s| s.name == word) {
                                hover_md = Some(format!("```php\n{}\n```\nDefined on line {}", sym.detail, sym.line + 1));
                            }
                        }
                    }
                    let resp = match hover_md {
                        Some(md) => format!(
                            "{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":{{\"contents\":{{\"kind\":\"markdown\",\"value\":\"{}\"}}}}}}",
                            format_id_json(req_id),
                            json_esc(&md)
                        ),
                        None => format!("{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":null}}", format_id_json(req_id)),
                    };
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
            "textDocument/definition" => {
                if let Some(req_id) = id {
                    let uri = params
                        .and_then(|p| p.get("textDocument"))
                        .and_then(|td| td.get("uri"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let line = params
                        .and_then(|p| p.get("position"))
                        .and_then(|pos| pos.get("line"))
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0) as usize;
                    let ch = params
                        .and_then(|p| p.get("position"))
                        .and_then(|pos| pos.get("character"))
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0) as usize;

                    let mut loc: Option<(usize, usize, usize)> = None;
                    if let Some(text) = docs.get(uri) {
                        let word = word_at_position(text, line, ch);
                        if !word.is_empty() {
                            if let Some(sym) = scan_doc_symbols(text).into_iter().find(|s| s.name == word) {
                                loc = Some((sym.line, sym.col, sym.col + sym.name.len()));
                            }
                        }
                    }
                    let resp = match loc {
                        Some((l, c0, c1)) => format!(
                            "{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":{{\"uri\":\"{}\",\"range\":{{\"start\":{{\"line\":{},\"character\":{}}},\"end\":{{\"line\":{},\"character\":{}}}}}}}}}",
                            format_id_json(req_id),
                            json_esc(uri),
                            l, c0, l, c1
                        ),
                        None => format!("{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":null}}", format_id_json(req_id)),
                    };
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
            "textDocument/documentSymbol" => {
                if let Some(req_id) = id {
                    let uri = params
                        .and_then(|p| p.get("textDocument"))
                        .and_then(|td| td.get("uri"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let mut items = Vec::new();
                    if let Some(text) = docs.get(uri) {
                        for sym in scan_doc_symbols(text) {
                            let c1 = sym.col + sym.name.len();
                            items.push(format!(
                                "{{\"name\":\"{}\",\"detail\":\"{}\",\"kind\":{},\"range\":{{\"start\":{{\"line\":{},\"character\":0}},\"end\":{{\"line\":{},\"character\":{}}}}},\"selectionRange\":{{\"start\":{{\"line\":{},\"character\":{}}},\"end\":{{\"line\":{},\"character\":{}}}}}}}",
                                json_esc(&sym.name),
                                json_esc(&sym.detail),
                                sym.kind,
                                sym.line, sym.line, c1,
                                sym.line, sym.col, sym.line, c1
                            ));
                        }
                    }
                    let resp = format!(
                        "{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":[{}]}}",
                        format_id_json(req_id),
                        items.join(",")
                    );
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
            "textDocument/formatting" => {
                if let Some(req_id) = id {
                    let uri = params
                        .and_then(|p| p.get("textDocument"))
                        .and_then(|td| td.get("uri"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let resp = if let Some(text) = docs.get(uri) {
                        let formatted = format_php_source(text);
                        let line_cnt = text.lines().count() + 1;
                        format!(
                            "{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":[{{\"range\":{{\"start\":{{\"line\":0,\"character\":0}},\"end\":{{\"line\":{},\"character\":0}}}},\"newText\":\"{}\"}}]}}",
                            format_id_json(req_id),
                            line_cnt,
                            json_esc(&formatted)
                        )
                    } else {
                        format!("{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":[]}}", format_id_json(req_id))
                    };
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
            _ => {
                if let Some(req_id) = id {
                    let resp = format!("{{\"jsonrpc\":\"2.0\",\"id\":{},\"result\":null}}", format_id_json(req_id));
                    let _ = send_lsp_message(&mut writer, &resp);
                }
            }
        }
    }
    Ok(())
}
