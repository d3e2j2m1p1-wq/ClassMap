# ClassMap Slides — Phase 7: the optional AI helper. Run from the repo folder, after unzipping Phase 7 over it.
$ErrorActionPreference = 'Stop'
npm install @mlc-ai/web-llm@0.2.84
if ($LASTEXITCODE) { throw 'npm install failed' }
npm run build
if ($LASTEXITCODE) { throw 'build failed' }
npx playwright test
if ($LASTEXITCODE) { throw 'some tests failed: nothing was committed' }
git add -A
git commit -m "Slides Phase 7: the optional on-device AI helper"
git push
