# Builds VPHP v1.0.0 Starter Release archive (zero external runtime вЂ” single self-contained vphpc.exe)
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Stage = Join-Path $PSScriptRoot "dist\vphp-v1.1.0-windows-x64"
$ZipPath = Join-Path $PSScriptRoot "dist\vphp-v1.1.0-windows-x64.zip"
$CompatZipPath = Join-Path $PSScriptRoot "dist\vphp-windows-x64.zip"
$StandaloneExe = Join-Path $PSScriptRoot "dist\vphpc-v1.1.0-windows-x64.exe"

Write-Host "[1/3] Compiling vphpc.exe v1.1.0 (release, watch + PHP 8 + native TLS SMTP)..."
Push-Location $PSScriptRoot
cargo build --release
Pop-Location

Write-Host "[2/3] Assembling zero-runtime VPHP v1.0.0 starter distribution..."
if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
New-Item -ItemType Directory -Force -Path $Stage | Out-Null

$BuiltExe = Join-Path $PSScriptRoot "target\release\vphpc.exe"
Copy-Item -Force $BuiltExe (Join-Path $Stage "vphpc.exe")
Copy-Item -Force $BuiltExe $StandaloneExe
Copy-Item -Force (Join-Path $PSScriptRoot "SETUP_GUIDE.md") (Join-Path $Stage "SETUP_GUIDE.md")
Copy-Item -Force (Join-Path $PSScriptRoot "src\rt\vphp_stubs.php") (Join-Path $Stage ".vphp_stubs.php")

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

[System.IO.File]::WriteAllText((Join-Path $Stage "vphp.cfg"), @"
[compiler]
entry = index.php
out_dir = build
name = app-server
env_file = .env
keep_cpp = false
opt = -O3

[app]
title = My VPHP v1.0 App
"@, $Utf8NoBom)

[System.IO.File]::WriteAllText((Join-Path $Stage ".env.example"), @"
APP_PORT=8080
LOG_LEVEL=info
LOG_HTTP=true
LOG_COLOR=true
STRICT_SITE_API=false
JWT_SECRET=change_me
"@, $Utf8NoBom)

[System.IO.File]::WriteAllText((Join-Path $Stage "index.php"), @"
<?php

function handle(string `$method, string `$path, string `$body): string {
    `$clean = path_clean(`$path);
    if (`$method === "GET" && `$clean === "/health") {
        return json_encode(["status" => "ok", "app" => cfg("title"), "vphp" => "1.0.0"]);
    }
    return json_encode(["message" => "Hello from VPHP v1.0.0!", "path" => `$clean]);
}

env_load(".env");
`$port = env_int("APP_PORT");
if (`$port === 0) {
    `$port = 8080;
}
log_info("Server listening on http://127.0.0.1:{`$port}");
vphp_http_serve(`$port, "handle");
"@, $Utf8NoBom)

Write-Host "[3/3] Creating starter archives (no external runtime folder needed)..."
if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }
if (Test-Path $CompatZipPath) { Remove-Item -Force $CompatZipPath }
Compress-Archive -Path "$Stage\*" -DestinationPath $ZipPath
Copy-Item -Force $ZipPath $CompatZipPath

Write-Host "Done!"
Write-Host "  Starter ZIP: $ZipPath"
Write-Host "  Standalone:  $StandaloneExe"
Write-Host "Upload to https://github.com/KnopMops/vondic-new/releases/tag/vphpc"
