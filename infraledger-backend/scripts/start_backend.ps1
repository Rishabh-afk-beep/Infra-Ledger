Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$backendRoot = Split-Path -Parent $PSScriptRoot
$pythonPath = Join-Path $backendRoot '.venv311\Scripts\python.exe'

if (-not (Test-Path $pythonPath)) {
  throw "Python interpreter not found at $pythonPath"
}

Push-Location $backendRoot
try {
  $listeners = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique

  foreach ($procId in $listeners) {
    if ($procId -and $procId -gt 0) {
      Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    }
  }

  & $pythonPath -m uvicorn app.main:app --host 127.0.0.1 --port 8000
}
finally {
  Pop-Location
}
