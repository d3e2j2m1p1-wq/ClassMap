# ClassMap Notes, N9: swipe an item left to delete it (with Undo), Delete crossed-off items, and a steady bar
# above the phone keyboard (the page stops scrolling under it). Builds on f284202.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n9.zip over it. Builds, runs the tests,
# and commits and pushes only if they all pass.
#   (no switch)  every test except Pixel's and Slides' own
#   -Full        every test, Pixel's and Slides' too, and the two speed tests
#   -Retry       only the tests that failed last time
param([switch]$Full, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
if ($Full) { $env:CM_ALL_TESTS = '1' } else { Remove-Item Env:CM_ALL_TESTS -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
npm run test:unit; Check 'the unit tests'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
else {
  npx playwright test --grep-invert "@speed"; Check 'the tests'
  if ($Full) { npx playwright test --grep "@speed" --workers=1; Check 'the speed tests' }
}
Remove-Item Env:CM_ALL_TESTS -ErrorAction SilentlyContinue
git add -A NOTES-N9.md deploy-notes-n9.ps1 src/notes/ui.js src/notes/listview.js src/notes/notes.css src/notes/es.js tests/notes-n9.spec.js tests/notes-n2.spec.js tests/notes-n1.spec.js tests/notes-n6.spec.js tests/live-relay.spec.js; Check 'git add'
git commit -m "ClassMap Notes, N9: swipe an item left to delete it (with Undo); Delete crossed-off items; while the phone keyboard is up the page stops scrolling and the bar stays right above the keyboard (it jumped on iPhones); new items and the caret stay in view above the bar."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Try it on the iPhone: a list with a dozen items, tap the bar, scroll up and down.' -ForegroundColor Green
