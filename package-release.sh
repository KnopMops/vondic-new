#!/usr/bin/env bash
set -euo pipefail

# Builds VPHP v1.6.0 Linux x64 Release archives for GitHub Releases
VER="1.6.0"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIST_DIR="$SCRIPT_DIR/dist"
STAGE="$DIST_DIR/vphp-v${VER}-linux-x64"
TAR_PATH="$DIST_DIR/vphp-v${VER}-linux-x64.tar.gz"
COMPAT_TAR="$DIST_DIR/vphp-linux-x64.tar.gz"
STANDALONE_BIN="$DIST_DIR/vphpc-v${VER}-linux-x64"

echo "[1/4] Compiling Linux vphpc v${VER} (release, LTO, zero external Rust deps)..."
(cd "$SCRIPT_DIR" && cargo build --release)

echo "[2/4] Assembling zero-runtime VPHP v${VER} Linux starter distribution..."
mkdir -p "$DIST_DIR"
rm -rf "$STAGE"
mkdir -p "$STAGE"

cp -f "$SCRIPT_DIR/target/release/vphpc" "$STAGE/vphpc"
chmod +x "$STAGE/vphpc"
cp -f "$STAGE/vphpc" "$STANDALONE_BIN"
cp -f "$SCRIPT_DIR/README.md" "$STAGE/README.md"
cp -f "$SCRIPT_DIR/SETUP_GUIDE.md" "$STAGE/SETUP_GUIDE.md"
cp -f "$SCRIPT_DIR/LICENSE" "$STAGE/LICENSE"
cp -f "$SCRIPT_DIR/src/rt/vphp_stubs.php" "$STAGE/.vphp_stubs.php"
cp -rf "$SCRIPT_DIR/editors/vscode-vphp" "$STAGE/vscode-vphp"
cp -rf "$SCRIPT_DIR/benchmarks" "$STAGE/benchmarks"

cat > "$STAGE/vphp.cfg" << EOF
[compiler]
entry = index.php
out_dir = build
name = app-server
env_file = .env
keep_cpp = false
opt = -O3

[app]
title = My VPHP v${VER} App
EOF

cat > "$STAGE/.env.example" << 'EOF'
APP_PORT=8080
LOG_LEVEL=info
LOG_HTTP=true
LOG_COLOR=true
STRICT_SITE_API=false
VPHP_HTTP_GZIP=true
VPHP_METRICS=true
JWT_SECRET=change_me
EOF

cat > "$STAGE/index.php" << EOF
<?php
declare(strict_types=1);

function handle(string \$method, string \$path, string \$body): string {
    \$clean = path_clean(\$path);
    if (\$method === "GET" && \$clean === "/health") {
        return json_encode(["status" => "ok", "app" => cfg("title"), "vphp" => "${VER}"]);
    }
    if (\$method === "GET" && \$clean === "/events") {
        \$stream = sse_event("hello", json_encode(["status" => "connected"]), "1");
        return sse_response(\$stream);
    }
    metrics_inc("app_hits_total");
    return json_encode(["message" => "Hello from VPHP v${VER}!", "path" => \$clean]);
}

env_load(".env");
http_set_gzip(true);
http_enable_metrics(true);
\$port = env_int("APP_PORT");
if (\$port === 0) {
    \$port = 8080;
}
log_info("Server listening on http://127.0.0.1:{\$port} (Gzip + SSE + /metrics enabled)");
vphp_http_serve(\$port, "handle");
EOF

echo "[3/4] Running smoke check on packaged binary..."
"$STAGE/vphpc" --version
"$STAGE/vphpc" check "$STAGE/index.php"

echo "[4/4] Creating GitHub Release tarballs..."
tar -czf "$TAR_PATH" -C "$DIST_DIR" "vphp-v${VER}-linux-x64"
cp -f "$TAR_PATH" "$COMPAT_TAR"

echo ""
echo "Release v${VER} ready for GitHub Releases:"
echo "  1. Starter TAR: $TAR_PATH"
echo "  2. Compat TAR:  $COMPAT_TAR"
echo "  3. Standalone:  $STANDALONE_BIN"
echo "Upload to https://github.com/KnopMops/vondic-new/releases/tag/vphpc"
