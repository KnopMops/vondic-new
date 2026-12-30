#!/usr/bin/env bash
set -euo pipefail

# Builds VPHP v1.0.0 Linux/Rocky Linux Starter Release (zero external runtime — single self-contained vphpc)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
STAGE="$SCRIPT_DIR/dist/vphp-v1.1.0-linux-x64"
TAR_PATH="$SCRIPT_DIR/dist/vphp-v1.1.0-linux-x64.tar.gz"
COMPAT_TAR="$SCRIPT_DIR/dist/vphp-linux-x64.tar.gz"
STANDALONE_BIN="$SCRIPT_DIR/dist/vphpc-v1.1.0-linux-x64"

echo "[1/3] Compiling Linux vphpc v1.1.0 (release, watch + PHP 8 + native TLS SMTP)..."
(cd "$SCRIPT_DIR" && cargo build --release)

echo "[2/3] Assembling zero-runtime VPHP v1.0.0 Linux starter distribution..."
rm -rf "$STAGE"
mkdir -p "$STAGE"

cp -f "$SCRIPT_DIR/target/release/vphpc" "$STAGE/vphpc"
chmod +x "$STAGE/vphpc"
cp -f "$STAGE/vphpc" "$STANDALONE_BIN"
cp -f "$ROOT_DIR/docs/VPHP_SETUP_GUIDE.md" "$STAGE/SETUP_GUIDE.md"
cp -f "$ROOT_DIR/backend/.vphp_stubs.php" "$STAGE/.vphp_stubs.php"

cat > "$STAGE/vphp.cfg" << 'EOF'
[compiler]
entry = index.php
out_dir = build
name = app-server
env_file = .env
keep_cpp = false
opt = -O3

[app]
title = My VPHP v1.0 App
EOF

cat > "$STAGE/.env.example" << 'EOF'
APP_PORT=8080
LOG_LEVEL=info
LOG_HTTP=true
LOG_COLOR=true
STRICT_SITE_API=false
JWT_SECRET=change_me
EOF

cat > "$STAGE/index.php" << 'EOF'
<?php

function handle(string $method, string $path, string $body): string {
    $clean = path_clean($path);
    if ($method === "GET" && $clean === "/health") {
        return json_encode(["status" => "ok", "app" => cfg("title"), "vphp" => "1.0.0"]);
    }
    return json_encode(["message" => "Hello from VPHP v1.0.0!", "path" => $clean]);
}

env_load(".env");
$port = env_int("APP_PORT");
if ($port === 0) {
    $port = 8080;
}
log_info("Server listening on http://127.0.0.1:{$port}");
vphp_http_serve($port, "handle");
EOF

echo "[3/3] Creating starter tarballs (no external runtime folder needed)..."
tar -czf "$TAR_PATH" -C "$SCRIPT_DIR/dist" vphp-v1.0.0-linux-x64
cp -f "$TAR_PATH" "$COMPAT_TAR"

echo "Done!"
echo "  Starter TAR: $TAR_PATH"
echo "  Standalone:  $STANDALONE_BIN"
echo "Upload to https://github.com/KnopMops/vondic-new/releases/tag/vphpc"
