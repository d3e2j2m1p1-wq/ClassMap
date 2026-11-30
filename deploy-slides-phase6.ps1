# ClassMap Slides — Phase 6. Run from the repo folder, after unzipping Phase 5 and Phase 6 over it.
$ErrorActionPreference = 'Stop'
npm install pdfjs-dist@6.5.438 mammoth@1.13.0 modern-screenshot@4.7.0 pdf-lib@1.17.1
npm run build
npx playwright test
git add -A
git add --renormalize tests/fixtures
git commit -m "Slides Phases 5 and 6: presenting, classroom blocks, export, sharing, Drive"
git push
