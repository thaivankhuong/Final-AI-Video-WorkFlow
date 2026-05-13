$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$env:DATABASE_URL = "sqlite:///./dev-ui.sqlite3"

Write-Host "[ui] repoRoot=$repoRoot"
Write-Host "[ui] DATABASE_URL=$env:DATABASE_URL"

python -m alembic upgrade head

$existing = Get-NetTCPConnection -LocalPort 3012 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
  $existing |
    Select-Object -ExpandProperty OwningProcess -Unique |
    ForEach-Object {
      Write-Host "[ui] stopping pid=$_ on port 3012"
      Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "[ui] starting uvicorn on http://127.0.0.1:3012"
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 3012

