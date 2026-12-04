# ClassMap catch-up: Slides phases 10 to 21 and the site fixes, in one test run and one push.
# First unzip these over C:\Users\D3E2J\ClassMap-repo IN THIS ORDER (later ones replace older copies
# of the same files): classmap-slides-phase10.zip, classmap-site-fixes.zip, classmap-slides-phase11.zip
# through classmap-slides-phase21.zip, then this zip. Then run this script.
# Builds, runs every test once, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/slides src/site/account.js src/site/home.css src/site/sub.js worker/index.js vite.config.js package.json package-lock.json public/favicon.ico public/icons public/ml app/index.html apps/index.html contact/index.html guides/boy-girl-seating-chart/index.html guides/classmap-library/index.html guides/classmap-notes/index.html guides/classmap-slides/index.html guides/classroom-seating-arrangements/index.html guides/group-seating-pairs-and-tables/index.html guides/how-to-make-a-seating-chart/index.html guides/index.html guides/seating-chart-for-substitute-teachers/index.html guides/separating-students/index.html index.html library/index.html pixel/index.html privacy/index.html slides/index.html tests/account.spec.js tests/site.spec.js tests/slides-access.spec.js tests/slides-arrange.spec.js tests/slides-board.spec.js tests/slides-brand.spec.js tests/slides-data.spec.js tests/slides-live.spec.js tests/slides-motion.spec.js tests/slides-photo.spec.js tests/slides-record.spec.js tests/slides-sizes.spec.js tests/slides-style.spec.js tests/slides-together.spec.js tests/slides-videoedit.spec.js; Check 'git add'
git add -A SITE-FIXES.md SLIDES-PHASE10.md SLIDES-PHASE11.md SLIDES-PHASE12.md SLIDES-PHASE13.md SLIDES-PHASE14.md SLIDES-PHASE15.md SLIDES-PHASE16.md SLIDES-PHASE17.md SLIDES-PHASE18.md SLIDES-PHASE19.md SLIDES-PHASE20.md SLIDES-PHASE21.md; Check 'git add (notes)'
git add -A deploy-site-fixes.ps1 deploy-slides-phase10.ps1 deploy-slides-phase11.ps1 deploy-slides-phase12.ps1 deploy-slides-phase13.ps1 deploy-slides-phase14.ps1 deploy-slides-phase15.ps1 deploy-slides-phase16.ps1 deploy-slides-phase17.ps1 deploy-slides-phase18.ps1 deploy-slides-phase19.ps1 deploy-slides-phase20.ps1 deploy-slides-phase21.ps1 deploy-catchup-10-21.ps1 CATCHUP-10-21.md; Check 'git add (scripts)'
git commit -m "Slides phases 10-21 and site fixes: styles, photos, arranging, sizes, video, live presenting, templates, boards, formulas and charts, edit together, video editor, accessibility"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed: Slides phases 10 to 21 and the site fixes.' -ForegroundColor Green
