# ClassMap Notes, N8 (the swap): /notes is the new Notes, /new-notes redirects, old fork addresses and its offline
# worker are handled, and the guide and privacy policy are updated. Builds on 8b01ef9 (N7).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-n8.zip over it. Builds, runs the tests,
# and commits and pushes only if they all pass. Then switch off the old Notes' route (NOTES-N8.md, "After deploying").
#   (no switch)  every test (about 15 minutes): this phase changes shared code (the site's offline worker,
#                the Worker, the catalog, the site pages)
#   -Quick       only the Notes, catalog and site tests: a few minutes
#   -Retry       only the tests that failed last time
param([switch]$Quick, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
npm run test:unit; Check 'the unit tests'
node tools/es-pages.mjs --check; Check 'the Spanish pages check'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif ($Quick) { npx playwright test notes-n catalog apps site phone-site; Check 'the Notes, catalog and site tests' }
else {
  npx playwright test --grep-invert "@speed"; Check 'the tests'
  npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
}
git add -A NOTES-N8.md deploy-notes-n8.ps1 README.md notes new-notes public/sw.js public/notes public/sitemap.xml worker/index.js vite.config.js src/notes src/site/catalog.js guides privacy es tools/es-pages.json tests; Check 'git add'
git commit -m "ClassMap Notes, N8 (the swap): /notes is the new Notes and /new-notes redirects to it; old fork addresses open the note they moved to; the fork's offline worker is replaced by one that clears its caches and removes itself; the fork's readable copies are dropped once moved; links, QR codes, Send to Notes and Recent point to /notes; the Notes guide and privacy policy describe the new Notes (Spanish pages regenerated)."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Now, in Cloudflare, remove the route classmap.dev/notes* from the classmap-notes Worker (NOTES-N8.md, "After deploying"); until then /notes is still the old Notes.' -ForegroundColor Green
