# The new Notes, N3 (tidy-up and settings): same-name stacks, Open-your-list chips, Archive, tidy-up (off, ask, automatic),
# optional folders, the first-run setup and a searchable Settings screen. Builds on 46c1bbb (N2).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n3.zip over it. Builds, runs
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
git add -A NOTES-N3.md deploy-notes-n3.ps1 src/notes tests/notes-n0.spec.js tests/notes-n1.spec.js tests/notes-n2.spec.js tests/notes-n3.spec.js tests/notes-year.js unit/notes; Check 'git add'
git commit -m "The new Notes, N3 (tidy-up and settings): notes with the same name stack; typing offers the notes you already have; Archive; tidy-up for notes not opened in months (off, ask, automatic; pins never move); optional one-level folders; a first-run setup with the four starred choices; Settings grouped as the plan says, with search. Fixes a menu closing the next one. Still at /new-notes/ (not listed)."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two. Then open classmap.dev/new-notes/ (hand checks in NOTES-N3.md).' -ForegroundColor Green
