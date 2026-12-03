# ClassMap - push 1 and push 2 together: the new home page and Apps page, and one Google sign-in.
# (Commits push 1's files too, so deploy-home-redesign.ps1 doesn't need to be run.)
# Sign in from the header of the home page or the Apps page; the account then shows in every app.
# Saving to your own Google Drive is still turned on in each app. Same Google permissions as before.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-sign-in.zip over it.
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
git add -A index.html apps privacy/index.html src/site vite.config.js public/sitemap.xml public/sw.js app/index.html src/storage/drive.js src/storage/classroom.js slides/index.html src/slides/main.js src/slides/drive.js src/library/gdrive.js src/collection/components/providers/AuthProvider.tsx src/collection/components/layout/AppShell.tsx pixel/index.html src/pixel/main.js tests/home.spec.js tests/apps.spec.js tests/site.spec.js tests/library4.spec.js tests/slides-launch.spec.js tests/account.spec.js tests/app.spec.js tests/pixel5.spec.js HOME-REDESIGN.md deploy-home-redesign.ps1 SIGN-IN.md deploy-sign-in.ps1; Check 'git add'
git commit -m "Website: new home page and Apps page (try every app on the page), and one Google sign-in for all of ClassMap (Sign in in the header, the same account in every app, Sign out on this device; Drive saving still turned on in each app)"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Open classmap.dev, tap Sign in at the top, then open any app to see your account there.' -ForegroundColor Green
