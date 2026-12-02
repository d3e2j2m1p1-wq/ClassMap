# ClassMap Library - your own files follow you through Google Drive: the list of manga chapters,
# videos and audiobook files syncs, "Keep in Google Drive" copies them into your Drive, and other
# devices get them with one tap.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-library-files.zip over it.
# Installs packages, builds, runs every test, and commits and pushes only if they all pass.
# Tests tagged @speed time themselves, so they run on their own after the rest.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests (use it when a fix
# changed only test files, so everything that passed before still passes).
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/library src/collection/lib/files src/collection/lib/google src/collection/manga src/collection/video src/collection/components/files src/collection/components/video src/collection/components/providers privacy/index.html GOOGLE_SETUP.md tests/library-files.spec.js tests/library3.spec.js tests/paint.spec.js tests/paint2.spec.js tests/pixel4.spec.js LIBRARY-FILES.md deploy-library-files.ps1; Check 'git add'
git commit -m "Library: your own files follow you - the file list syncs, Keep in Google Drive copies them to your Drive, other devices get them in one tap"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. On the PC turn on Keep in Google Drive under the manga; on the phone sync, then Get it' -ForegroundColor Green
