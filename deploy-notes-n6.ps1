# The new Notes, N6 (connected): From ClassMap into pages, lists and boards; Send to Slides; Recent; a readable copy
# for the other apps; a copy in Google Drive when turned on; Export everything and Bring back. Builds on 0438ed9 (N5).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n6.zip over it. Builds, runs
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
git add -A NOTES-N6.md deploy-notes-n6.ps1 src/notes src/site/catalog.js src/site/grab.js src/site/gpill.js tests/notes-n1.spec.js tests/notes-n3.spec.js tests/notes-n6.spec.js tests/live-relay.spec.js unit/notes; Check 'git add'
git commit -m "The new Notes, N6 (connected): From ClassMap (a seating chart or a class into a page, names into a list, sticky notes or a picture onto a board); Send to Slides; Recent in the app bar; a readable copy of pages and lists for the other apps; #take for what other apps send; a copy in Google Drive when turned on (one file plus a pictures folder, merged with Yjs); Export everything as a .zip and Bring back a backup. Settings: Saving."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two. Then open classmap.dev/new-notes/ (hand checks in NOTES-N6.md).' -ForegroundColor Green
