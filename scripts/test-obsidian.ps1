# Launch Obsidian for UI tests with a persistent, pre-trusted profile.
#
# Why this exists: creating a new APPDATA/user-data-dir for every test makes
# Obsidian treat the vault and its plugins as unknown, so it always asks the
# user to trust the vault author. Never start a fresh profile for routine UI
# tests. The profile below is initialized once, trusted once, and then reused.
#
# The profile is deliberately outside the repository: it contains Obsidian's
# local storage and is large.
[CmdletBinding()]
param(
    [string]$VaultPath = 'F:\OBtest\test',
    [int]$Port = 9222,
    [string]$ProfileRoot = (Join-Path $env:LOCALAPPDATA 'fakecard-test-profile'),
    [switch]$SkipDeploy
)

$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$userData = Join-Path $ProfileRoot 'UserData'
$roaming = Join-Path $ProfileRoot 'Roaming'
$pluginDir = Join-Path $VaultPath '.obsidian\plugins\fakecard'

if (-not (Test-Path (Join-Path $userData 'obsidian.json'))) {
    throw @"
Test profile not initialized: $userData

Create it once by copying the already-trusted Obsidian profile, launch it,
and click "信任仓库作者并启用插件" a single time. After that this script
reuses the profile and must not delete it. Do not create a fresh profile
for every test: that is what causes the repeated trust prompt.
"@
}

if (-not (Test-Path $pluginDir)) {
    throw "fakecard plugin directory not found: $pluginDir"
}

if (-not $SkipDeploy) {
    foreach ($file in @('main.js', 'manifest.json', 'styles.css')) {
        $source = Join-Path $repo $file
        if (-not (Test-Path $source)) {
            throw "Build output missing: $source. Run npm run build first."
        }
        Copy-Item $source (Join-Path $pluginDir $file) -Force
    }
}

# Select the requested vault without asking the user to pick a folder. Vault
# ids are Obsidian's own; update only entries already registered in the
# persistent profile, and use the URI fallback when the vault is new.
$configPath = Join-Path $userData 'obsidian.json'
if (Test-Path $configPath) {
    $config = Get-Content $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $wanted = [System.IO.Path]::GetFullPath($VaultPath).TrimEnd('\')
    $matched = $false
    foreach ($property in $config.vaults.PSObject.Properties) {
        $entry = $property.Value
        $entryPath = [System.IO.Path]::GetFullPath([string]$entry.path).TrimEnd('\')
        $isWanted = $entryPath -ieq $wanted
        if ($isWanted) { $matched = $true }
        $entry | Add-Member -NotePropertyName open -NotePropertyValue $isWanted -Force
    }
    # Write UTF-8 WITHOUT BOM: PowerShell 5.1's -Encoding UTF8 adds a BOM that
    # makes Obsidian treat the vault registry as invalid, re-register the vault
    # with a new random id, and show the "信任仓库作者" prompt every launch.
    $json = $config | ConvertTo-Json -Depth 8
    [System.IO.File]::WriteAllText($configPath, $json, (New-Object System.Text.UTF8Encoding($false)))
}

$helper = Join-Path $repo 'scripts\test-obsidian-open.mjs'

# Reuse a running test instance if this port is already alive, but still run
# the helper so the window is maximized and the test vault is on screen.
try {
    $existing = Invoke-RestMethod "http://127.0.0.1:$Port/json/list" -TimeoutSec 1
    if ($existing) {
        Write-Output "Obsidian CDP already available: http://127.0.0.1:$Port"
        if (Test-Path $helper) {
            & node $helper $Port $VaultPath
            if ($LASTEXITCODE -ne 0) {
                throw "The test vault did not open or fakecard did not load (node exit $LASTEXITCODE)."
            }
        }
        return
    }
} catch {
    # Not running; start it below.
}

# Launch with windowsHide so the first frame never paints on the primary
# monitor, move every window to the secondary monitor, then show them.
$launcher = Join-Path $repo 'scripts\launch-test-obsidian.mjs'
if (-not (Test-Path $launcher)) { throw "Launcher missing: $launcher" }
& node $launcher $Port $VaultPath
if ($LASTEXITCODE -ne 0) {
    throw "The test vault did not open or fakecard did not load (node exit $LASTEXITCODE)."
}

Write-Output "CDP: http://127.0.0.1:$Port"
Write-Output "Vault: $VaultPath"
Write-Output "Profile: $ProfileRoot"
Write-Output 'Reuse this profile for every UI test; never create a fresh APPDATA/profile.'
Write-Output "After tests: .\scripts\test-obsidian-cleanup.ps1 -Port $Port -CloseWindow"
