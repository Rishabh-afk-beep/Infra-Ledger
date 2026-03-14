Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$backendRoot = Split-Path -Parent $PSScriptRoot
$pythonPath = Join-Path $backendRoot '.venv311\Scripts\python.exe'
$scriptPath = Join-Path $PSScriptRoot 'backend_smoke_check.py'

if (-not (Test-Path $pythonPath)) {
  throw "Python interpreter not found at $pythonPath"
}

if (-not (Test-Path $scriptPath)) {
  throw "Smoke check script not found at $scriptPath"
}

Push-Location $backendRoot
try {
  & $pythonPath $scriptPath
}
finally {
  Pop-Location
}
