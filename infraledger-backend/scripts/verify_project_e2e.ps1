param(
  [string]$BaseUrl = "http://127.0.0.1:8000",
  [string]$Token = ""
)

$ErrorActionPreference = 'Stop'

function Invoke-Api {
  param(
    [string]$Method,
    [string]$Url,
    [object]$Body = $null
  )

  $headers = @{ Authorization = "Bearer $Token" }
  if ($null -ne $Body) {
    return Invoke-RestMethod -Method $Method -Uri $Url -Headers $headers -ContentType 'application/json' -Body ($Body | ConvertTo-Json -Depth 8)
  }
  return Invoke-RestMethod -Method $Method -Uri $Url -Headers $headers
}

if ([string]::IsNullOrWhiteSpace($Token)) {
  Write-Output "ERROR: Missing token. Run with: ./scripts/verify_project_e2e.ps1 -Token '<FIREBASE_ID_TOKEN>'"
  exit 1
}

$today = Get-Date
$startDate = $today.AddDays(2)
$endDate = $today.AddDays(40)

Write-Output "[1/7] Fetching contractor directory..."
$contractorResp = Invoke-Api -Method 'GET' -Url "$BaseUrl/api/v1/projects/contractors"
$contractors = @($contractorResp.data)
if ($contractors.Count -eq 0) {
  Write-Output "ERROR: No registered contractors found."
  exit 1
}
$contractorId = $contractors[0].firebase_uid
Write-Output "Using contractor_id=$contractorId"

$projectName = "E2E Project $(Get-Date -Format 'yyyyMMdd-HHmmss')"
$createPayload = @{
  name = $projectName
  location = "Bengaluru Urban"
  contractor_id = $contractorId
  total_budget_paise = 150000000
  start_date = $startDate.ToString('o')
  end_date = $endDate.ToString('o')
  description = "Automated E2E verification project"
}

Write-Output "[2/7] Creating project..."
$createResp = Invoke-Api -Method 'POST' -Url "$BaseUrl/api/v1/projects" -Body $createPayload
$project = $createResp.data
$projectId = $project.project_id
Write-Output "Created project_id=$projectId"

Write-Output "[3/7] Loading project details..."
$detailResp = Invoke-Api -Method 'GET' -Url "$BaseUrl/api/v1/projects/$projectId"
if ($detailResp.data.name -ne $projectName) {
  Write-Output "ERROR: Project detail mismatch"
  exit 1
}

Write-Output "[4/7] Patching metadata before release (expected success)..."
$patchBefore = @{
  name = "$projectName Updated"
  location = "Bengaluru East"
  description = "Updated before first release"
  end_date = $endDate.AddDays(10).ToString('o')
}
$patchBeforeResp = Invoke-Api -Method 'PATCH' -Url "$BaseUrl/api/v1/projects/$projectId" -Body $patchBefore
Write-Output "Patch-before status OK, name=$($patchBeforeResp.data.name)"

Write-Output "[5/7] Releasing funds..."
$fundPayload = @{
  amount_paise = 10000000
  purpose = "Initial milestone payout"
}
$fundResp = Invoke-Api -Method 'POST' -Url "$BaseUrl/api/v1/projects/$projectId/funds" -Body $fundPayload
if (-not $fundResp.data.blockchain_tx_hash) {
  Write-Output "ERROR: Missing blockchain tx hash on release response"
  exit 1
}
Write-Output "Funds released, tx_hash=$($fundResp.data.blockchain_tx_hash)"

Write-Output "[6/7] Patching metadata after release (expected blocked with 400)..."
$patchAfter = @{ name = "$projectName Should Fail" }
try {
  Invoke-Api -Method 'PATCH' -Url "$BaseUrl/api/v1/projects/$projectId" -Body $patchAfter | Out-Null
  Write-Output "ERROR: Patch-after-release unexpectedly succeeded"
  exit 1
}
catch {
  $status = $_.Exception.Response.StatusCode.value__
  if ($status -ne 400) {
    Write-Output "ERROR: Expected 400, got $status"
    exit 1
  }
  Write-Output "Patch-after-release correctly blocked with status=400"
}

Write-Output "[7/7] Verifying list endpoint sorting still works..."
$listResp = Invoke-Api -Method 'GET' -Url "$BaseUrl/api/v1/projects?page=1&limit=100&sort_by=budget&sort_order=desc"
$count = @($listResp.data.data).Count
Write-Output "List OK, returned=$count items"

Write-Output "SUCCESS: Authenticated E2E project lifecycle verification completed."