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
    "0.4.3" = @{
        "MacroHard-Todo_0.4.3_windows_x64_portable.zip" = "20789aeba9bef86867e123c946fd77c230f07641c2c8c04945d1d1510eeb8357"
        "MacroHard.Todo_0.4.3_x64-setup.exe" = "f97a47f093fb37a561996cfb5873ea0c9c64aaf921cf6526f2cef77f7d5e7921"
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
if ($zipHash -ne $sums[$ZipName]) {
    throw "SHA256 mismatch for $ZipName against SHA256SUMS.txt (got $zipHash, expected $($sums[$ZipName]))"
}
Write-Host "SHA256 matches SHA256SUMS.txt: $zipHash"

if ($KnownHashes.ContainsKey($Version)) {
    $pinned = $KnownHashes[$Version]
    if (-not $pinned.ContainsKey($ZipName)) {
        throw "No pinned hash for $ZipName (version $Version)"
    }
    if ($zipHash -ne $pinned[$ZipName].ToLowerInvariant()) {
        throw "SHA256 mismatch for $ZipName against pinned hash"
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

$ExtractDir = Join-Path $CacheDir "extract-v$Version"
if (Test-Path -LiteralPath $ExtractDir) {
    Remove-Item -LiteralPath $ExtractDir -Recurse -Force
}
New-Item -ItemType Directory -Path $ExtractDir -Force | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($zipCache)
try {
    $entry = $archive.Entries | Where-Object { $_.Name -ieq "macrohard-todo.exe" } | Select-Object -First 1
    if ($null -eq $entry) {
        throw "macrohard-todo.exe not found inside $ZipName"
    }
    $exeExtract = Join-Path $ExtractDir "macrohard-todo.exe"
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $exeExtract, $true)
} finally {
    $archive.Dispose()
}
Write-Host "Extracted macrohard-todo.exe: $exeExtract ($((Get-Item -LiteralPath $exeExtract).Length) bytes, sha256 $(Get-Sha256 -Path $exeExtract))"

$csPath = Join-Path $LocalDir "windows\installer\MacroHardTodoSetup.cs"
$pyPath = Join-Path $LocalDir "webdav_server.py"
if (-not (Test-Path -LiteralPath $csPath)) {
    throw "Missing $csPath"
}
if (-not (Test-Path -LiteralPath $pyPath)) {
    throw "Missing $pyPath"
}

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path -LiteralPath $csc)) {
    throw "csc.exe not found at $csc"
}
$OutDir = Join-Path $RepoRoot "dist\installer"
if (-not (Test-Path -LiteralPath $OutDir)) {
    New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}
$OutExe = Join-Path $OutDir "MacroHard-Todo-Setup.exe"
if (Test-Path -LiteralPath $OutExe) {
    Remove-Item -LiteralPath $OutExe -Force
}

$cscArgs = @(
    "/nologo",
    "/target:winexe",
    "/codepage:65001",
    "/optimize+",
    "/out:$OutExe",
    "/r:System.dll",
    "/r:System.Windows.Forms.dll",
    "/r:System.Drawing.dll",
    "/r:System.Security.dll",
    "/r:System.IO.Compression.FileSystem.dll",
    "/resource:$exeExtract,MHT_EXE",
    "/resource:$pyPath,MHT_DAV",
    $csPath
)
& $csc @cscArgs
if ($LASTEXITCODE -ne 0) {
    throw "csc.exe failed with exit code $LASTEXITCODE"
}
if (-not (Test-Path -LiteralPath $OutExe)) {
    throw "Installer output was not created: $OutExe"
}

$outHash = Get-Sha256 -Path $OutExe
Write-Host "Installer: $OutExe ($((Get-Item -LiteralPath $OutExe).Length) bytes)"
Write-Host "SHA256: $outHash"
