[CmdletBinding()]
param(
    [string]$Version = "0.4.2"
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir "..\..\..")).Path
$LocalDir = Join-Path $RepoRoot "local"
$ReleaseBase = "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v$Version"

$ZipName = "MacroHard-Todo_${Version}_windows_x64_portable.zip"
$SetupName = "MacroHard.Todo_${Version}_x64-setup.exe"
$SumsName = "SHA256SUMS.txt"

$KnownHashes = @{
    "0.4.2" = @{
        "MacroHard-Todo_0.4.2_windows_x64_portable.zip" = "5f1f57828c05b236233fde16c20e0580c762326958016c267d0106825337435d"
        "MacroHard.Todo_0.4.2_x64-setup.exe" = "5b70df41dbc0a941a182d11d0797080b962e55d9297df42de540b3b2c71ec296"
    }
}

function Get-Sha256 {
    param([Parameter(Mandatory = $true)][string]$Path)
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Get-ReleaseAsset {
    param(
        [Parameter(Mandatory = $true)][string]$Url,
        [Parameter(Mandatory = $true)][string]$Destination
    )
    if (Test-Path -LiteralPath $Destination) {
        Write-Host "Using cached $(Split-Path -Leaf $Destination)"
        return
    }
    Write-Host "Downloading $Url"
    Invoke-WebRequest -Uri $Url -OutFile $Destination -UseBasicParsing
}

function Write-Utf8NoBom {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Text
    )
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Text, $encoding)
}

$CacheDir = Join-Path $env:TEMP "macrohard-todo"
if (-not (Test-Path -LiteralPath $CacheDir)) {
    New-Item -ItemType Directory -Path $CacheDir -Force | Out-Null
}
$zipCache = Join-Path $CacheDir $ZipName
$sumsCache = Join-Path $CacheDir ("SHA256SUMS-v$Version.txt")

Get-ReleaseAsset -Url "$ReleaseBase/$ZipName" -Destination $zipCache
Get-ReleaseAsset -Url "$ReleaseBase/$SumsName" -Destination $sumsCache

$sums = @{}
$sumsLines = Get-Content -LiteralPath $sumsCache -Encoding UTF8
foreach ($line in $sumsLines) {
    $trimmed = $line.Trim()
    if ($trimmed -match '^([0-9a-fA-F]{64})\s+\*?(.+)$') {
        $sums[$Matches[2].Trim()] = $Matches[1].ToLowerInvariant()
    }
}
if (-not $sums.ContainsKey($ZipName)) {
    throw "SHA256SUMS.txt has no entry for $ZipName"
}

$zipHash = Get-Sha256 -Path $zipCache
$expectedFromSums = $sums[$ZipName]
if ($zipHash -ne $expectedFromSums) {
    throw "SHA256 mismatch for $ZipName against SHA256SUMS.txt (got $zipHash, expected $expectedFromSums)"
}
Write-Host "SHA256 matches SHA256SUMS.txt: $zipHash"

if ($KnownHashes.ContainsKey($Version)) {
    $pinned = $KnownHashes[$Version]
    if (-not $pinned.ContainsKey($ZipName)) {
        throw "No pinned hash for $ZipName (version $Version)"
    }
    $pinnedZip = $pinned[$ZipName].ToLowerInvariant()
    if ($zipHash -ne $pinnedZip) {
        throw "SHA256 mismatch for $ZipName against pinned hash (got $zipHash, expected $pinnedZip)"
    }
    foreach ($name in $pinned.Keys) {
        if ($sums.ContainsKey($name) -and $sums[$name] -ne $pinned[$name].ToLowerInvariant()) {
            throw "SHA256SUMS.txt entry for $name diverges from pinned hash"
        }
    }
    Write-Host "SHA256 matches pinned hash for version $Version"
} else {
    Write-Warning "No pinned hash embedded for version $Version; verified against SHA256SUMS.txt only"
}

$DistRoot = Join-Path $RepoRoot "dist\portable"
$BundleName = "MacroHard-Todo-Portable-$Version"
$BundleDir = Join-Path $DistRoot $BundleName
$ZipOut = Join-Path $DistRoot "$BundleName.zip"

if (-not (Test-Path -LiteralPath $DistRoot)) {
    New-Item -ItemType Directory -Path $DistRoot -Force | Out-Null
}
if (Test-Path -LiteralPath $BundleDir) {
    Remove-Item -LiteralPath $BundleDir -Recurse -Force
}
New-Item -ItemType Directory -Path $BundleDir -Force | Out-Null

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($zipCache)
try {
    $entry = $archive.Entries | Where-Object { $_.Name -ieq "macrohard-todo.exe" } | Select-Object -First 1
    if ($null -eq $entry) {
        throw "macrohard-todo.exe not found inside $ZipName"
    }
    $exeOut = Join-Path $BundleDir "macrohard-todo.exe"
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $exeOut, $true)
} finally {
    $archive.Dispose()
}

$serverSrc = Join-Path $LocalDir "webdav_server.py"
if (-not (Test-Path -LiteralPath $serverSrc)) {
    throw "Missing $serverSrc"
}
Copy-Item -LiteralPath $serverSrc -Destination (Join-Path $BundleDir "webdav_server.py") -Force

$startCmd = @"
@echo off
setlocal
where pythonw >nul 2>&1
if %errorlevel%==0 (
  start "" pythonw "%~dp0webdav_server.py" --env "%~dp0webdav.env" --auto-init
) else (
  echo Python (pythonw) nao encontrado. Abrindo somente o MacroHard Todo.
)
start "" "%~dp0macrohard-todo.exe"
endlocal
"@
$startCmd = $startCmd -replace "`r?`n", "`r`n"
Write-Utf8NoBom -Path (Join-Path $BundleDir "Iniciar MacroHard Todo.cmd") -Text $startCmd

$readme = @"
MacroHard Todo - versao portatil $Version
=========================================

O que e:
Pacote portatil do MacroHard Todo (app oficial para Windows) acompanhado de um
servidor WebDAV local em Python, para sincronizar o app com o celular.

Como usar:
1. Extraia esta pasta para o local desejado.
2. De dois cliques em "Iniciar MacroHard Todo.cmd".
   - Se pythonw estiver no PATH, o servidor WebDAV local e iniciado na porta
     8789 (somente 127.0.0.1) e, na primeira execucao, cria o arquivo
     webdav.env e a pasta sync-data ao lado deste arquivo.
   - Em seguida o macrohard-todo.exe e aberto.
   - Sem pythonw no PATH, apenas o app e aberto.
3. Os dados do app ficam em %APPDATA%\com.macrohardtodo.app (todo-data.json).
4. Os dados de sincronizacao ficam na pasta sync-data.
5. A senha do WebDAV fica no arquivo webdav.env (linha MHT_WEBDAV_PASS).
   Nao compartilhe o webdav.env.

Celular:
Consulte docs/FEATURE-2-CELULAR.md no repositorio ou o arquivo
ACESSO-CELULAR.txt criado ao lado do webdav.env.
"@
$readme = $readme -replace "`r?`n", "`r`n"
Write-Utf8NoBom -Path (Join-Path $BundleDir "LEIA-ME.txt") -Text $readme

if (Test-Path -LiteralPath $ZipOut) {
    Remove-Item -LiteralPath $ZipOut -Force
}
[System.IO.Compression.ZipFile]::CreateFromDirectory(
    $BundleDir,
    $ZipOut,
    [System.IO.Compression.CompressionLevel]::Optimal,
    $true
)

$exePath = Join-Path $BundleDir "macrohard-todo.exe"
$zipOutHash = Get-Sha256 -Path $ZipOut
Write-Host "Portable folder: $BundleDir"
Write-Host "macrohard-todo.exe: $exePath ($((Get-Item -LiteralPath $exePath).Length) bytes, sha256 $(Get-Sha256 -Path $exePath))"
Write-Host "Portable zip: $ZipOut ($((Get-Item -LiteralPath $ZipOut).Length) bytes)"
Write-Host "SHA256: $zipOutHash"
