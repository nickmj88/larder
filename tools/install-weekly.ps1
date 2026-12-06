# Sets up the weekly Larder price refresh on Windows.
# Run from the larder folder, in PowerShell:
#   powershell -ExecutionPolicy Bypass -File tools\install-weekly.ps1
#   powershell -ExecutionPolicy Bypass -File tools\install-weekly.ps1 -Time "18:30"
#   powershell -ExecutionPolicy Bypass -File tools\install-weekly.ps1 -Remove
#
# Runs every Wednesday (when the supermarkets' specials change) at the time
# given, only while you are signed in. If the PC was off or asleep, it runs as
# soon as it can afterwards.

param(
  [string]$Time = "10:00",
  [switch]$Remove
)

$ErrorActionPreference = "Stop"
$TaskName = "Larder weekly prices"

if ($Remove) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Removed the '$TaskName' task."
  exit 0
}

$Repo = Split-Path -Parent $PSScriptRoot
$Node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $Node) { throw "Node.js was not found. Install it from https://nodejs.org (LTS), then run this again." }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git was not found. Install Git for Windows from https://git-scm.com, then run this again." }
if (-not (Test-Path (Join-Path $Repo "tools\links.json"))) { Write-Warning "Nothing linked yet. Run: node tools\link.mjs --from larder-backup.json" }

$Action = New-ScheduledTaskAction -Execute $Node -Argument "tools\refresh.mjs" -WorkingDirectory $Repo
$Trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Wednesday -At $Time
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2) -RunOnlyIfNetworkAvailable
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Principal $Principal -Description "Reads Larder's linked product prices and pushes app/prices.json." -Force | Out-Null

Write-Host "Done. '$TaskName' runs every Wednesday at $Time from $Repo."
Write-Host "Run it now to test:  Start-ScheduledTask -TaskName '$TaskName'"
Write-Host "Results are logged in tools\refresh.log"
