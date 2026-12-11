param([switch]$Lan)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
$previousAddress = $env:BIND_ADDRESS
function New-Secret([int]$length) {
    $bytes = New-Object byte[] $length
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}
try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install and start Docker Desktop (Linux containers) first.' }
    if (-not (Test-Path '.env')) {
        $lines = @(
            "DB_PASSWORD=$(New-Secret 24)",
            "JWT_SECRET=$(New-Secret 32)",
            "ADMIN_LOGIN=admin",
            "ADMIN_PASSWORD=$(New-Secret 16)",
            "LED_PORT=8879"
        )
        [IO.File]::WriteAllLines((Join-Path $PSScriptRoot '.env'), $lines, [Text.Encoding]::ASCII)
    }
    if ($Lan) { $env:BIND_ADDRESS = '0.0.0.0' }
    docker compose up -d --build --wait
    if ($LASTEXITCODE -ne 0) { throw 'Startup failed. Check docker compose logs --tail=100.' }
    $port = ((docker compose port server 8879) -split ':')[-1]
    Write-Host "LED Control: http://localhost:$port"
    Write-Host 'Initial admin credentials are in .env in this folder.'
    if ($Lan) { Write-Host "Android Box: http://<IPv4-of-this-PC>:$port" }
} finally {
    if ($null -eq $previousAddress) { Remove-Item Env:BIND_ADDRESS -ErrorAction SilentlyContinue } else { $env:BIND_ADDRESS = $previousAddress }
    Pop-Location
}
