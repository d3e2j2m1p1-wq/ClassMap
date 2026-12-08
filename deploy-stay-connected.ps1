# ClassMap: stay connected to Google Drive (sign in once; refreshes, tabs and every app keep the
# connection). Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-stay-connected.zip over it.
# Builds, runs every test, and commits and pushes only if they all pass. Then see STAY-CONNECTED.md
# for the one-time setup (redirect URI, In production, and the two wrangler secrets).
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
git add -A worker/google.js worker/index.js src/site/gtoken.js src/site/account.js src/storage/drive.js src/library/gdrive.js src/collection/components/providers/AuthProvider.tsx src/slides/drive.js playwright.config.js tests/google-stay.spec.js privacy/index.html STAY-CONNECTED.md deploy-stay-connected.ps1; Check 'git add'
git commit -m "Stay connected to Google Drive: one lasting connection for every app, held in a locked cookie on the device"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Now the one-time setup in STAY-CONNECTED.md (if not done yet), then check https://classmap.dev/api/google/status' -ForegroundColor Green
