# Builds VPHP v1.6.1 + VPHP Framework v2.0.0 Release archives for GitHub Releases
$ErrorActionPreference = "Stop"

$Ver = "1.6.1"
$FwVer = "2.0.0"
$DistDir = Join-Path $PSScriptRoot "dist"
$Stage = Join-Path $DistDir "vphp-v$Ver-windows-x64"
$ZipPath = Join-Path $DistDir "vphp-v$Ver-windows-x64.zip"
$CompatZipPath = Join-Path $DistDir "vphp-windows-x64.zip"
$StandaloneExe = Join-Path $DistDir "vphpc-v$Ver-windows-x64.exe"
$VsCodeZip = Join-Path $DistDir "vscode-vphp-v$Ver.zip"
$FrameworkZip = Join-Path $DistDir "vphp-framework-v$FwVer.zip"

Write-Host "[1/4] Compiling vphpc.exe v$Ver (release, LTO, zero external Rust deps)..."
Push-Location $PSScriptRoot
cargo build --release
Pop-Location

Write-Host "[2/4] Assembling zero-runtime VPHP v$Ver starter distribution..."
New-Item -ItemType Directory -Force -Path $DistDir | Out-Null
if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
New-Item -ItemType Directory -Force -Path $Stage | Out-Null

$BuiltExe = Join-Path $PSScriptRoot "target\release\vphpc.exe"
Copy-Item -Force $BuiltExe (Join-Path $Stage "vphpc.exe")
Copy-Item -Force $BuiltExe $StandaloneExe
Copy-Item -Force (Join-Path $PSScriptRoot "README.md") (Join-Path $Stage "README.md")
Copy-Item -Force (Join-Path $PSScriptRoot "SETUP_GUIDE.md") (Join-Path $Stage "SETUP_GUIDE.md")
Copy-Item -Force (Join-Path $PSScriptRoot "LICENSE") (Join-Path $Stage "LICENSE")
Copy-Item -Force (Join-Path $PSScriptRoot "src\rt\vphp_stubs.php") (Join-Path $Stage ".vphp_stubs.php")
Copy-Item -Recurse -Force (Join-Path $PSScriptRoot "editors\vscode-vphp") (Join-Path $Stage "vscode-vphp")
Copy-Item -Recurse -Force (Join-Path $PSScriptRoot "benchmarks") (Join-Path $Stage "benchmarks")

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
title = My VPHP v$Ver App
"@, $Utf8NoBom)

[System.IO.File]::WriteAllText((Join-Path $Stage ".env.example"), @"
APP_PORT=8080
LOG_LEVEL=info
LOG_HTTP=true
LOG_COLOR=true
STRICT_SITE_API=false
VPHP_HTTP_GZIP=true
VPHP_METRICS=true
JWT_SECRET=change_me
"@, $Utf8NoBom)

[System.IO.File]::WriteAllText((Join-Path $Stage "index.php"), @"
<?php
declare(strict_types=1);

function handle(string `$method, string `$path, string `$body): string {
    `$clean = path_clean(`$path);
    if (`$method === "GET" && `$clean === "/health") {
        return json_encode(["status" => "ok", "app" => cfg("title"), "vphp" => "$Ver"]);
    }
    if (`$method === "GET" && `$clean === "/events") {
        `$stream = sse_event("hello", json_encode(["status" => "connected"]), "1");
        return sse_response(`$stream);
    }
    metrics_inc("app_hits_total");
    return json_encode(["message" => "Hello from VPHP v$Ver!", "path" => `$clean]);
}

env_load(".env");
http_set_gzip(true);
http_enable_metrics(true);
`$port = env_int("APP_PORT");
if (`$port === 0) {
    `$port = 8080;
}
log_info("Server listening on http://127.0.0.1:{`$port} (Gzip + SSE + /metrics enabled)");
vphp_http_serve(`$port, "handle");
"@, $Utf8NoBom)

Write-Host "[3/4] Running smoke check on packaged binary..."
& (Join-Path $Stage "vphpc.exe") --version
& (Join-Path $Stage "vphpc.exe") check (Join-Path $Stage "index.php")

Write-Host "[4/4] Creating GitHub Release archives..."
if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }
if (Test-Path $CompatZipPath) { Remove-Item -Force $CompatZipPath }
if (Test-Path $VsCodeZip) { Remove-Item -Force $VsCodeZip }
if (Test-Path $FrameworkZip) { Remove-Item -Force $FrameworkZip }

Compress-Archive -Path "$Stage\*" -DestinationPath $ZipPath
Copy-Item -Force $ZipPath $CompatZipPath
Compress-Archive -Path (Join-Path $PSScriptRoot "editors\vscode-vphp\*") -DestinationPath $VsCodeZip
Compress-Archive -Path (Join-Path $PSScriptRoot "framework\*") -DestinationPath $FrameworkZip

Write-Host ""
Write-Host "Release v$Ver + Framework v$FwVer ready for GitHub Releases:"
Write-Host "  1. VPHP v$Ver ZIP:      $ZipPath"
Write-Host "  2. Framework v${FwVer}:   $FrameworkZip"
Write-Host "  3. Standalone EXE:      $StandaloneExe"
Write-Host "  4. VS Code Ext ZIP:     $VsCodeZip"
Write-Host "Upload to https://github.com/KnopMops/vondic-new/releases/tag/vphpc"
