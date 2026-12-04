# ClassMap Slides phase 17: Boards. A big space with sticky notes, a pen, a highlighter and an
# eraser, plus five board templates (Brainstorm, KWL chart, Venn diagram, T-chart, Question parking lot).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase17.zip over it.
# Builds, runs every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/slides tests/slides-board.spec.js tests/slides-brand.spec.js SLIDES-PHASE17.md deploy-slides-phase17.ps1; Check 'git add'
git commit -m "Slides phase 17: Boards with sticky notes, pen, highlighter, eraser and board templates"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: New deck > Board, or Templates > Boards.' -ForegroundColor Green
