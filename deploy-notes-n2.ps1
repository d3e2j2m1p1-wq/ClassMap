# The new Notes, N2 (pages): the writing editor (Tiptap, MIT) with headings, checklists, tables and pictures, the / menu,
# a checklist that becomes a list, clean printing; the home bar starts a page (- for a list). Builds on ad5770f (N1).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n2.zip over it. Builds, runs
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
git add -A NOTES-N2.md deploy-notes-n2.ps1 package.json package-lock.json vite.config.js src/notes tests/notes-n0.spec.js tests/notes-n1.spec.js tests/notes-n2.spec.js unit/notes; Check 'git add'
git commit -m "The new Notes, N2 (pages): a writing editor (Tiptap 3, MIT, free extensions) kept as a Yjs document, with headings, bold and italic, lists, checklists, tables and pictures (kept on the device), a / menu, a toolbar above the phone keyboard, a checklist that becomes a list, and clean printing. The home bar now starts a page; a dash first starts a list. Still at /new-notes/ (not listed)."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two. Then open classmap.dev/new-notes/ (hand checks in NOTES-N2.md).' -ForegroundColor Green
