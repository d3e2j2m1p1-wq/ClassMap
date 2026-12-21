# The new Notes, N0 (groundwork): the empty app at the hidden address /new-notes/, notes saved on the
# device as Yjs documents, the 7-day trash, Spanish, the phone layout and offline. Builds on commit a8feb80.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n0.zip over it. Builds, runs
# every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
npm run test:unit; Check 'the unit tests'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A NOTES-N0.md README.md deploy-notes-n0.ps1 new-notes/index.html public/sw.js src/main.js src/notes tests/notes-n0.spec.js unit/notes vite.config.js; Check 'git add'
git commit -m "The new Notes, N0 (groundwork): the empty app at /new-notes/ (not listed) with the app bar, themes, Spanish and the phone layout; every note saved on the device as a Yjs document; a trash that empties after 7 days; opens offline. The service worker now skips only /notes and /notes/..."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two. Then open classmap.dev/new-notes/ (hand checks in NOTES-N0.md).' -ForegroundColor Green
