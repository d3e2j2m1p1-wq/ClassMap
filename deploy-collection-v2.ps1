# ClassMap Library - My collection (Vetro), Phase V2 (includes V1): calendar, stats, settings,
# video player, search by frame, and manga from your own files.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-collection-v2.zip over it.
# Installs packages, builds, runs every test, and commits and pushes only if they all pass.
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# Vetro's online manga reader is not part of ClassMap
Remove-Item -Recurse -Force src\collection\components\manga -ErrorAction SilentlyContinue

npm install; Check 'npm install'
npm run build; Check 'the build'
npx playwright test; Check 'the tests'
git add package.json package-lock.json vite.config.js postcss.config.cjs library/collection src/collection worker/index.js worker/vetro library/index.html src/library/main.js src/library/library.css src/library/es.js privacy/index.html tests/collection.spec.js tests/collection2.spec.js NOTES-COLLECTION-V1.md NOTES-COLLECTION-V2.md deploy-collection-v1.ps1 deploy-collection-v2.ps1; Check 'git add'
git commit -m "Library: My collection (Vetro) V1 + V2 - collection, search, titles, calendar, stats, settings, player, frame search, manga from files"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare deploys it in a minute or two: open classmap.dev/library/collection/' -ForegroundColor Green
Write-Host 'Optional: add your TMDB key as a secret (see NOTES-COLLECTION-V1.md).' -ForegroundColor Green
