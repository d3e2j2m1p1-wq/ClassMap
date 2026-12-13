# The ClassMap loader (Twin Orbit, in ClassMap colours) in every app. Builds on commit 0f88177.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-loader.zip over it. Builds, runs
# every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/site/orbit.css src/site/orbit.js src/collection/components/ui/twin-orbit.tsx tests/orbit.spec.js app/index.html library/index.html pixel/index.html slides/index.html src/main.js src/pixel/main.js src/slides/main.js src/collection/main.tsx src/collection/components/books/ImportBooksSheet.tsx src/collection/components/files/AttachFiles.tsx src/collection/components/files/CloudBar.tsx src/collection/components/search/FrameSearchPanel.tsx src/collection/components/search/SearchPreviewSheet.tsx src/collection/components/settings/AiConnectSheet.tsx src/collection/components/share/ShareCardModal.tsx src/collection/components/stats/FlipStatTile.tsx src/collection/components/video/VideoFilesPanel.tsx src/collection/manga/MangaFilesPanel.tsx src/collection/manga/MangaReader.tsx src/collection/pages/books-id.tsx src/collection/pages/calendar.tsx src/collection/pages/search.tsx src/collection/pages/title-id.tsx src/library/send.js src/pixel/ui/share.js src/share/shareUI.js src/slides/send.js src/slides/sharedlg.js src/slides/slides.css src/slides/videoedit.js src/storage/classroom.js src/site/home.js LOADER.md deploy-loader.ps1; Check 'git add'
git commit -m "The ClassMap loader: Twin Orbit (from Loading UI, MIT) in ClassMap colours, while each app starts and wherever it waits"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two.' -ForegroundColor Green
