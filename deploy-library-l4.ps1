# ClassMap Library - Phases L2, L3 and L4: checkouts and reading logs, the audiobook player,
# and stats, sharing, Send & receive, the guide and the home page.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-library-l4.zip over it.
# (This replaces the L2 and L3 zips: it has them too.) Builds, runs every test, and commits and
# pushes only if they all pass.
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm run build; Check 'the build'
npx playwright test; Check 'the tests'
git add src/library src/share/transfer.js src/slides/es.js src/site/home.css index.html privacy/index.html guides/classmap-library guides/index.html public/sitemap.xml tests/library2.spec.js tests/library3.spec.js tests/library4.spec.js NOTES-LIBRARY-L2.md NOTES-LIBRARY-L3.md NOTES-LIBRARY-L4.md deploy-library-l4.ps1; Check 'git add'
git commit -m "Library L2-L4: checkouts and reading logs, the audiobook player, stats, cards, certificates, Book talk, Send & receive, guide and home page"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare deploys it in a minute or two: open classmap.dev and classmap.dev/library' -ForegroundColor Green
