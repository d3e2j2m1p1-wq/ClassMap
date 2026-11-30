# ClassMap Slides — Phase 8: polish and launch. Run from the repo folder, after unzipping Phase 8 over it.
$ErrorActionPreference = 'Stop'
npm run build
if ($LASTEXITCODE) { throw 'build failed' }
npx playwright test
if ($LASTEXITCODE) { throw 'some tests failed: nothing was committed' }
git add -A
git commit -m "Slides Phase 8: deck check, keyboard and screen readers, big decks, guide and homepage"
git push
