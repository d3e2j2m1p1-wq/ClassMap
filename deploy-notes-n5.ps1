# The new Notes, N5 (live boards): a board goes live over ClassMap's relay (direct connection first); guests join
# at /new-notes/join/ with a code or QR code; approval, offline additions, cursors, class mode. Builds on 32425cb (N4).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n5.zip over it. Builds, runs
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
git add -A NOTES-N5.md deploy-notes-n5.ps1 README.md vite.config.js public/sw.js new-notes/join src/notes tests/notes-n2.spec.js tests/notes-n3.spec.js tests/notes-n5.spec.js tests/live-relay.spec.js unit/notes; Check 'git add'
git commit -m "The new Notes, N5 (live boards): a board goes live over ClassMap's relay, direct first and locked either way; guests join at /new-notes/join/ with a code or QR code and the two check words; the host picks Edit or With approval (frames with names, Approve / Reject); offline additions come back for approval; named cursors; class mode (up to 39, sticky notes only, Lock the board, Follow me); guests may keep a copy. Settings: Boards and live. The relay is unchanged and keeps nothing."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two. Then open classmap.dev/new-notes/ (hand checks in NOTES-N5.md).' -ForegroundColor Green
