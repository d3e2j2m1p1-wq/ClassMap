# ClassMap Library: Books (was Class shelf) first, the Collection in Spanish, sentence-case labels,
# honest homepage wording. Needs the app bar batch (classmap-app-bar.zip) deployed first.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-library-books.zip over it.
# Builds, runs every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }
if (-not (Test-Path src/site/appbar.js)) { Write-Host 'Stopped: deploy classmap-app-bar.zip first (src/site/appbar.js is missing).' -ForegroundColor Red; exit 1 }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/collection/components/audio/AudiobookPlayerProvider.tsx src/collection/components/books/ImportBooksSheet.tsx src/collection/components/collection/ClassMapCards.tsx src/collection/components/collection/FilterSortSheet.tsx src/collection/components/collection/QuickTitleSheet.tsx src/collection/components/collection/TitleCard.tsx src/collection/components/details/CardCommentSheet.tsx src/collection/components/details/SeasonsAccordion.tsx src/collection/components/layout/AppShell.tsx src/collection/components/search/FrameSearchPanel.tsx src/collection/components/search/SearchPreviewSheet.tsx src/collection/components/settings/AiConnectSheet.tsx src/collection/components/share/ShareCardModal.tsx src/collection/components/video/VideoPlayerModal.tsx src/collection/main.tsx src/collection/pages/books-id.tsx src/collection/pages/books.tsx src/collection/pages/calendar.tsx src/collection/pages/class.tsx src/collection/pages/home.tsx src/collection/pages/offline.tsx src/collection/pages/search.tsx src/collection/pages/secret.tsx src/collection/pages/settings.tsx src/collection/pages/stats.tsx src/collection/pages/title-id.tsx src/collection/types/media.ts src/collection/translate.js src/collection/es.js library/index.html library/collection/index.html src/library/main.js src/library/cards.js src/library/es.js src/site/demos/library.js index.html src/site/strings.js privacy/index.html guides/classmap-library/index.html tests/library-spanish.spec.js tests/collection.spec.js tests/collection2.spec.js tests/collection3.spec.js tests/collection-look.spec.js tests/collection-strip.spec.js tests/library-merge.spec.js tests/library-files.spec.js tests/library.spec.js tests/library4.spec.js tests/apps.spec.js LIBRARY-BOOKS.md deploy-library-books.ps1; Check 'git add'
git commit -m "Library: Books first, the Collection in Spanish, sentence-case labels, honest homepage wording"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Open classmap.dev/library/ (it opens on Books).' -ForegroundColor Green
