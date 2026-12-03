# ClassMap site fixes: the home page's top strip is filled, the wren favicon for search results
# (favicon.ico plus 48 and 96 px icons on every page), the contact email is ClassMapCreate@gmail.com,
# and the account button's picture or colour can be changed (kept on this device only).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-site-fixes.zip over it.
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
git add -A public/favicon.ico public/icons src/site/home.css src/site/account.js src/site/sub.js tests/account.spec.js tests/site.spec.js app/index.html apps/index.html contact/index.html guides/boy-girl-seating-chart/index.html guides/classmap-library/index.html guides/classmap-notes/index.html guides/classmap-slides/index.html guides/classroom-seating-arrangements/index.html guides/group-seating-pairs-and-tables/index.html guides/how-to-make-a-seating-chart/index.html guides/index.html guides/seating-chart-for-substitute-teachers/index.html guides/separating-students/index.html index.html library/index.html pixel/index.html privacy/index.html slides/index.html  SITE-FIXES.md deploy-site-fixes.ps1; Check 'git add'
git commit -m "Site fixes: fill the home page's top strip, wren favicon for search, ClassMapCreate@gmail.com, account picture or colour you can change"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Google Search Console, use URL Inspection on https://classmap.dev/ and press Request indexing so Google picks up the wren icon.' -ForegroundColor Green
