# ClassMap Library - Phase L1: shelf and catalogue (classmap.dev/library).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-library-l1.zip over it.
# Builds, runs every test, and commits and pushes only if they all pass.
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm run build; Check 'the build'
npx playwright test; Check 'the tests'
git add library src/library public/library-manifest.json public/sw.js public/sitemap.xml vite.config.js src/main.js worker/index.js privacy/index.html tests/library.spec.js tests/fixtures/cover.png NOTES-LIBRARY-L1.md deploy-library-l1.ps1; Check 'git add'
git commit -m "Library L1: shelf and catalogue (classmap.dev/library)"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare deploys it in a minute or two: open classmap.dev/library' -ForegroundColor Green
