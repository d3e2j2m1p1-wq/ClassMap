# ClassMap Slides phase 11: photo tools. Crop, zoom, flip, 12 shapes, 12 filters and 7 sliders;
# Remove background and Make bigger on the device; Your pictures; Free photos (CC0 and public
# domain, from Openverse through ClassMap's worker).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase11.zip over it.
# Installs packages (onnxruntime-web is new), builds, runs every test, and commits and pushes only
# if they all pass. The worker changed too (/api/photos for free photos).
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A package.json package-lock.json vite.config.js public/ml src/slides worker/index.js privacy/index.html tests/slides-photo.spec.js SLIDES-PHASE11.md deploy-slides-phase11.ps1; Check 'git add'
git commit -m "Slides phase 11: photo tools (crop, shapes, filters, remove background, make bigger), Your pictures, free photos"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides, pick a picture and press Photo. Insert > Free photos searches Openverse.' -ForegroundColor Green
