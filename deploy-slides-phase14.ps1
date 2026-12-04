# ClassMap Slides phase 14: present and record (a lesson video saved on this device), and the deck
# as a video (MP4, or WebM where MP4 can't be made) or a looping GIF.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase14.zip over it.
# Installs packages (mp4-muxer, webm-muxer, gifenc are new), builds, runs every test, and commits
# and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A package.json package-lock.json src/slides privacy/index.html tests/slides-record.spec.js SLIDES-PHASE14.md deploy-slides-phase14.ps1; Check 'git add'
git commit -m "Slides phase 14: present and record, video (MP4/WebM) and GIF export"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: Share > Video, GIF, or Record yourself presenting.' -ForegroundColor Green
