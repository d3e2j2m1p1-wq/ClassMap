# ClassMap Seating charts: Google Drive sync never loses lists (merge instead of replace; same-name and
# changed-on-both lists are asked about, with Compare), and Before sync keeps a copy from before each sync.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-sync-safe.zip over it.
# Builds, runs every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/storage/syncplan.js src/storage/syncui.js src/storage/snapshots.js src/storage/device.js src/storage/drive.js src/storage/landingData.js src/storage/backup.js src/styles/sync.css src/main.js app/index.html src/i18n/es.js tests/sync.spec.js tests/share.spec.js SYNC-SAFE.md deploy-sync-safe.ps1; Check 'git add'
git commit -m "Seating sync: never lose lists; ask about same-name and changed-on-both lists with Compare; Before sync copies"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. On each device, open Seating charts once so the new sync is the one that runs.' -ForegroundColor Green
