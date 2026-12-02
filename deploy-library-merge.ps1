# ClassMap Library - merge Library and My collection into one app called Library,
# with Google Drive sync, light and dark mode, files from this computer or Google Drive in every
# add pop-up, and no links to streaming or store sites.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-library-merge.zip over it.
# Removes the old sign-in files, installs packages, builds, runs every test, and commits and pushes
# only if they all pass.
# Tests tagged @speed time themselves, so they run on their own after the rest.
# -SpeedOnly: skip the main run and only run the @speed tests (use it when the main run already
# passed on these same files and only a @speed test failed).
# -Retry: run again only the tests that failed last time, then the @speed tests (use it when a fix
# changed only test files, so everything that passed before still passes).
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# Old email sign-in (Supabase) and R2 attachments: replaced by Google Drive sync
$gone = @(
  'src/collection/pages/login.tsx',
  'src/collection/lib/supabase/client.ts',
  'src/collection/lib/supabase/syncEngine.ts',
  'src/collection/lib/supabase/r2Attachments.ts'
)
foreach ($f in $gone) { if (Test-Path $f) { Remove-Item $f; Write-Host "Removed $f" } }
if ((Test-Path 'src/collection/lib/supabase') -and -not (Get-ChildItem 'src/collection/lib/supabase')) { Remove-Item 'src/collection/lib/supabase' }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/collection src/library src/ui/themeSwitch.js src/layout/roomCheck.js src/pixel/gallery.js library/index.html library/collection/index.html index.html guides/classmap-library/index.html privacy/index.html vite.config.js tests GOOGLE_SETUP.md LIBRARY-MERGE.md deploy-library-merge.ps1; Check 'git add'
git commit -m "Library: one app (Collection + Class shelf), Google Drive sync in place of email sign-in, light and dark lens, files from this computer or Google Drive in every add pop-up, no streaming or store links"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare deploys it in a minute or two: open classmap.dev/library/ and tap Sync with Google Drive' -ForegroundColor Green
