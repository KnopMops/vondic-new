# VPHP Language Support for VS Code & Antigravity

Zero-dependency IDE extension powered by the native `vphpc lsp` Language Server (JSON-RPC 2.0 over stdio).

## Features
- **Live Diagnostics:** Instant syntax, lexer, parser, and static type/OOP checks as you type (no `g++` needed).
- **IntelliSense Completion:** All VPHP runtime built-ins (`pdo_*`, `redis_*`, `http_request`, `gzip_*`, `sse_*`, `metrics_*`, `pg_*`, `ws_*`, `jwt_*`, `argon2_*`), PHP 8.x keywords, and your project's functions/classes/enums.
- **Hover Docs:** Full PHP signature & module documentation on hover.
- **Go to Definition & Document Outline:** Jump to functions, classes, interfaces, traits, and enums (`F12` / `Ctrl+Shift+O`).
- **Document Formatting:** Format PHP files natively (`Shift+Alt+F`).
- **Commands:** `VPHP: Check Project`, `VPHP: Build Production Binary`, `VPHP: Run Native Unit Tests`, `VPHP: Restart Language Server`.
- **`vphp.cfg` Syntax Highlighting.**

## Installation (No `npm install` Required)

1. Copy or symlink this folder into your VS Code / Antigravity extensions directory:
   - **Windows:** `%USERPROFILE%\.vscode\extensions\vscode-vphp`
   - **Linux/macOS:** `~/.vscode/extensions/vscode-vphp`
2. Ensure `vphpc` (or `vphpc.exe`) is in your `PATH` or workspace root, or set `"vphp.compilerPath"` in Settings.
3. Reload the editor window — LSP starts automatically for `.php` files!
