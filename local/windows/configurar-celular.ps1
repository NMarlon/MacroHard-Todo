[CmdletBinding()]
param(
    [string]$EnvFile = (Join-Path $env:LOCALAPPDATA "Programs\MacroHard-Todo-Local\webdav.env"),
    [string]$TailnetHost = ""
)

$ErrorActionPreference = "Stop"

function Get-EnvValue {
    param([string]$Path, [string]$Key)
    if (-not (Test-Path -LiteralPath $Path)) { return $null }
    foreach ($raw in (Get-Content -LiteralPath $Path -Encoding UTF8)) {
        $line = $raw.Trim()
        if ($line.Length -eq 0 -or $line.StartsWith("#")) { continue }
        $idx = $line.IndexOf("=")
        if ($idx -le 0) { continue }
        if ($line.Substring(0, $idx).Trim() -eq $Key) {
            $value = $line.Substring($idx + 1).Trim()
            if ($value.Length -ge 2 -and (($value[0] -eq '"' -and $value[-1] -eq '"') -or ($value[0] -eq "'" -and $value[-1] -eq "'"))) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            return $value
        }
    }
    return $null
}

$envPath = [System.IO.Path]::GetFullPath($EnvFile)
if (-not (Test-Path -LiteralPath $envPath)) {
    Write-Host "webdav.env nao encontrado em: $envPath"
    Write-Host "Instale primeiro com MacroHard-Todo-Setup.exe ou informe -EnvFile."
    exit 1
}

$user = Get-EnvValue -Path $envPath -Key "MHT_WEBDAV_USER"
if ([string]::IsNullOrWhiteSpace($user)) { $user = "marlon" }
$port = Get-EnvValue -Path $envPath -Key "MHT_WEBDAV_PORT"
if ([string]::IsNullOrWhiteSpace($port)) { $port = "8789" }

$tsExe = $null
$cmd = Get-Command tailscale -ErrorAction SilentlyContinue
if ($null -ne $cmd) {
    $tsExe = $cmd.Source
} elseif (Test-Path -LiteralPath "C:\Program Files\Tailscale\tailscale.exe") {
    $tsExe = "C:\Program Files\Tailscale\tailscale.exe"
}

$hostName = $TailnetHost.Trim().TrimEnd(".")
if ($null -ne $tsExe) {
    Write-Host "Garantindo tailscale serve (HTTPS 8445 -> 127.0.0.1:$port)..."
    $serveOutput = & $tsExe serve --bg --https=8445 "http://127.0.0.1:$port" 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Aviso: tailscale serve retornou codigo $LASTEXITCODE."
    }
    if ($serveOutput) {
        $serveOutput | ForEach-Object { Write-Host $_ }
    }
    if ([string]::IsNullOrWhiteSpace($hostName)) {
        try {
            $json = (& $tsExe status --json 2>$null | Out-String)
            $match = [regex]::Match($json, '"Self"\s*:\s*\{.*?"DNSName"\s*:\s*"([^"]+)"', [System.Text.RegularExpressions.RegexOptions]::Singleline)
            if ($match.Success) {
                $hostName = $match.Groups[1].Value.Trim().TrimEnd(".")
            }
        } catch {
            Write-Host "Aviso: nao foi possivel ler o DNS do tailnet."
        }
    }
} else {
    Write-Host "Aviso: tailscale nao encontrado (PATH nem C:\Program Files\Tailscale\tailscale.exe)."
}

if ([string]::IsNullOrWhiteSpace($hostName)) {
    $hostName = "SEU-PC.SEUTAILNET.ts.net"
    Write-Host "Aviso: DNS do tailnet nao detectado; usando placeholder."
}

Write-Host ""
Write-Host "MacroHard Todo - acesso pelo celular"
Write-Host "URL WebDAV: https://${hostName}:8445/mht"
Write-Host "Usuario: $user"
Write-Host "Senha: veja MHT_WEBDAV_PASS no arquivo $envPath"
Write-Host "Config: $envPath"
Write-Host ""
Write-Host "No celular: Settings > WebDAV Sync > informe URL, usuario e senha > Test connection > Save & Sync."
