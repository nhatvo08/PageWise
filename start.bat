@echo off
setlocal EnableExtensions

cd /d "%~dp0"

set "NODE_BIN="
set "PORTABLE_DIR=%CD%\.pagewise\runtime\node-v24"

rem Use a clean PowerShell helper to decide whether system Node is compatible (even major >= 24)
rem and, if not, ensure portable Node 24 LTS is downloaded into .pagewise\runtime\node-v24.
for /f "usebackq delims=" %%R in (`powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$usePortable = $env:PAGEWISE_USE_PORTABLE_NODE -eq '1';" ^
  "if (-not $usePortable) {" ^
  "  $cmd = Get-Command node -ErrorAction SilentlyContinue;" ^
  "  if ($cmd) {" ^
  "    $v = (& $cmd.Source -p 'process.versions.node' 2>$null).Trim();" ^
  "    if ($v -match '^(\d+)\.') {" ^
  "      $maj = [int]$Matches[1];" ^
  "      if ($maj -ge 24 -and ($maj %% 2) -eq 0) { Write-Output $cmd.Source; exit 0 }" ^
  "    }" ^
  "  }" ^
  "}" ^
  "$portableExe = Join-Path $env:PORTABLE_DIR 'node.exe';" ^
  "if (Test-Path $portableExe) { Write-Output $portableExe; exit 0 }" ^
  "exit 2"`) do set "NODE_BIN=%%R"

if defined NODE_BIN goto :run_app

echo [pagewise] Compatible Node.js 24 LTS not found on PATH.
echo [pagewise] May chua co Node.js 24 LTS tuong thich. Dang tu dong tai Node 24 LTS portable...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12;" ^
  "$arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' };" ^
  "$baseUrl = 'https://nodejs.org/dist/latest-v24.x/';" ^
  "$sums = (Invoke-WebRequest -UseBasicParsing -Uri ($baseUrl + 'SHASUMS256.txt')).Content -split \"`n\";" ^
  "$pattern = '([0-9a-fA-F]{64})\s+(node-v24\.\d+\.\d+-win-' + $arch + '\.zip)$';" ^
  "$match = $sums | ForEach-Object { if ($_.Trim() -match $pattern) { @{ Hash = $Matches[1].ToLower(); File = $Matches[2] } } } | Select-Object -First 1;" ^
  "if (-not $match) { throw 'Could not find Node 24 LTS Windows archive in SHASUMS256.txt' };" ^
  "$runtimeRoot = Join-Path $PWD '.pagewise\runtime';" ^
  "$targetDir = Join-Path $runtimeRoot 'node-v24';" ^
  "$tmpZip = Join-Path $runtimeRoot $match.File;" ^
  "$tmpExtract = Join-Path $runtimeRoot '_extract_node24';" ^
  "New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null;" ^
  "Write-Host ('[pagewise] Downloading ' + $match.File + '...');" ^
  "Invoke-WebRequest -UseBasicParsing -Uri ($baseUrl + $match.File) -OutFile $tmpZip;" ^
  "$actualHash = (Get-FileHash -Path $tmpZip -Algorithm SHA256).Hash.ToLower();" ^
  "if ($actualHash -ne $match.Hash) { Remove-Item -Force $tmpZip; throw 'SHA-256 verification failed for ' + $match.File };" ^
  "if (Test-Path $tmpExtract) { Remove-Item -Recurse -Force $tmpExtract };" ^
  "Expand-Archive -Path $tmpZip -DestinationPath $tmpExtract -Force;" ^
  "Remove-Item -Force $tmpZip;" ^
  "$inner = Get-ChildItem -Directory $tmpExtract | Select-Object -First 1;" ^
  "if (Test-Path $targetDir) { Remove-Item -Recurse -Force $targetDir };" ^
  "Move-Item -Path $inner.FullName -Destination $targetDir;" ^
  "Remove-Item -Recurse -Force $tmpExtract;" ^
  "Write-Host '[pagewise] Portable Node 24 LTS ready.'"

if errorlevel 1 (
  echo.
  echo [pagewise] Failed to download portable Node 24 LTS.
  echo [pagewise] Khong the tai Node 24 LTS portable. Vui long kiem tra ket noi mang hoac cai Node 24 LTS tu https://nodejs.org/
  echo.
  pause
  exit /b 1
)

set "NODE_BIN=%PORTABLE_DIR%\node.exe"

:run_app
for %%I in ("%NODE_BIN%") do set "NODE_DIR=%%~dpI"
set "PATH=%NODE_DIR%;%PATH%"

"%NODE_BIN%" scripts\start-standalone.mjs --open %*
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
  echo.
  echo [pagewise] PageWise exited with code %EXIT_CODE%.
  echo [pagewise] Tip / Goi y: Run `npm run doctor` to inspect your environment.
  echo.
  pause
)

exit /b %EXIT_CODE%
