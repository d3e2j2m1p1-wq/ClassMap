# The new Notes, N7 (moving over): the first time it opens, the notes the old Notes (the AFFiNE fork) kept in this
# browser come over, read straight from its IndexedDB; Settings brings in anything written there since. Builds on 3e2bf81 (N6).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n7.zip over it. Builds, runs the
# tests for what this phase changed, and commits and pushes only if they all pass.
#   (no switch)  the unit tests and the new Notes' own tests (tests/notes-n*): a few minutes. This phase
#                changes only the new Notes, so the other apps' tests have nothing new to check.
#   -Full        every test, as before (about 15 minutes): before N8, and whenever shared code changes
#   -Retry       only the tests that failed last time
param([switch]$Full, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
npm run test:unit; Check 'the unit tests'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif ($Full) {
  npx playwright test --grep-invert "@speed"; Check 'the tests'
  npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
}
else { npx playwright test notes-n; Check 'the Notes tests' }
git add -A NOTES-N7.md deploy-notes-n7.ps1 src/notes tests/affine-fixture.js tests/notes-n6.spec.js tests/notes-n7.spec.js unit/notes; Check 'git add'
git commit -m "The new Notes, N7 (moving over): the first time it opens, the old Notes' (AFFiNE fork's) notes on this device come over, read only from its IndexedDB: writing of every kind, whiteboards as boards (both sides kept), pictures, links between pages, the top folder, favorites as pins, the trash; once each, with Settings → Saving bringing in what's new. Nothing leaves the device."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two. Then open classmap.dev/new-notes/ (hand checks in NOTES-N7.md).' -ForegroundColor Green
