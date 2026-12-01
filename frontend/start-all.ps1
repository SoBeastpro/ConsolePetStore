$ErrorActionPreference = "Stop"
# Поднимает PostgreSQL, Spring Boot и web-клиент (nginx) одной командой.
$Root = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $Root ".env"
if (-not (Test-Path $EnvFile)) { throw "Не найден $EnvFile. Скопируйте .env.example в .env и задайте пароли." }

Set-Location $Root
docker compose --env-file $EnvFile -f backend/docker-compose.yml -f frontend/docker-compose.frontend.yml up -d --build --wait
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$appPort = "8080"
foreach ($line in Get-Content -LiteralPath $EnvFile) {
    if ($line -match '^\s*APP_PORT=(.+)$') { $appPort = $Matches[1].Trim() }
}

Write-Host ""
Write-Host "Web-клиент: http://localhost:3000"
Write-Host "API:        http://localhost:${appPort}/api"
Write-Host "Swagger:    http://localhost:3000/swagger-ui.html (после входа администратором)"
Write-Host "Health:     http://localhost:${appPort}/actuator/health"
