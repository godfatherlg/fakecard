# Close all tabs left in the dedicated fakecard test vault.
[CmdletBinding()]
param(
    [int]$Port = 9222,
    [switch]$CloseWindow
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$helper = Join-Path $repo 'scripts\test-obsidian-cleanup.mjs'

if (-not (Test-Path $helper)) {
    throw "Cleanup helper not found: $helper"
}

& node $helper $Port
if ($LASTEXITCODE -ne 0) {
    throw "Could not close the test tabs (node exit $LASTEXITCODE)."
}

if ($CloseWindow) {
    # Obsidian keeps one empty "New tab" alive after the last content leaf is
    # detached. Closing the dedicated test window is the only way to leave no
    # tabs at all. Match the test profile, never the user's main Obsidian.
    $pattern = 'fakecard-test-profile|remote-debugging-port=' + [regex]::Escape([string]$Port)
    $procs = Get-CimInstance Win32_Process -Filter "Name='Obsidian.exe'" |
        Where-Object { $_.CommandLine -match $pattern }
    foreach ($proc in $procs) {
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Write-Output "Closed the dedicated test window (port $Port)."
}
