# ClassMap: one Google Drive pill in every app's header (connected, synced, uploading, downloading,
# offline) and a square EN / ES language button. Run from C:\Users\D3E2J\ClassMap-repo after
# unzipping classmap-header-pill.zip over it. Builds, runs every test, and commits and pushes only
# if they all pass.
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
git add -A src/site/drivestatus.js src/site/gpill.js src/site/gpill.css src/site/appbar.js src/site/appbar.css src/storage/drive.js src/main.js app/index.html src/library/gdrive.js src/collection/components/providers/AuthProvider.tsx src/collection/components/layout/AppShell.tsx src/slides/drive.js src/slides/main.js src/slides/es.js src/pixel/main.js pixel/index.html worker/google.js tests/drive-pill.spec.js tests/account.spec.js tests/appbar.spec.js tests/app.spec.js tests/sync.spec.js tests/spanish.spec.js tests/library-merge.spec.js tests/library-files.spec.js tests/google-stay.spec.js tests/pixel-share.spec.js tests/slides.spec.js HEADER-PILL.md deploy-header-pill.ps1 tests/collection-look.spec.js tests/pixel5.spec.js; Check 'git add'
git commit -m "One header: a Google Drive pill (connected, synced, uploading, downloading, offline) and a square language button in every app"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Then open https://classmap.dev/api/google/status to check the client ID.' -ForegroundColor Green
