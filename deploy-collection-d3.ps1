# ClassMap Library - My collection (Vetro), D3, fixes from the D2 test run (includes V1-V3, D1 and D2): the secret folder,
# sign-in and sync, AI comments with your own key, and Audiobookshelf in ClassMap Library.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-collection-d3.zip over it.
# Optional: -SupabaseUrl and -SupabaseAnonKey turn on sign-in (see NOTES-COLLECTION-V3.md).
# Installs packages, builds, runs every test, and commits and pushes only if they all pass.
param([string]$SupabaseUrl = '', [string]$SupabaseAnonKey = '')
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# Vetro's online manga reader and its old sign-in page are not part of ClassMap
Remove-Item -Recurse -Force src\collection\components\manga -ErrorAction SilentlyContinue
Remove-Item -Force src\collection\pages\auth-callback.tsx -ErrorAction SilentlyContinue
Remove-Item -Force src\collection\ClassMapBar.tsx -ErrorAction SilentlyContinue

$extra = @()
if ($SupabaseUrl -and $SupabaseAnonKey) {
  if ($SupabaseUrl -notmatch '^https://[a-z0-9-]+\.supabase\.co/?$') { Write-Host 'Stopped: the Supabase URL should look like https://YOURPROJECT.supabase.co' -ForegroundColor Red; exit 1 }
  $lines = @("VITE_SUPABASE_URL=$($SupabaseUrl.TrimEnd('/'))", "VITE_SUPABASE_ANON_KEY=$SupabaseAnonKey")
  [System.IO.File]::WriteAllLines((Join-Path (Get-Location) '.env.production'), $lines)
  Write-Host 'Wrote .env.production: sign-in will be on.' -ForegroundColor Green
  $extra = @('.env.production')
} elseif (Test-Path .env.production) {
  $extra = @('.env.production')
} else {
  Write-Host 'No Supabase project given: sign-in stays hidden (everything else works).' -ForegroundColor Yellow
}

npm install; Check 'npm install'
npm run build; Check 'the build'
npx playwright test; Check 'the tests'
git add -A package.json package-lock.json vite.config.js postcss.config.cjs library/collection src/collection worker/index.js worker/vetro library/index.html src/library privacy/index.html tests/collection.spec.js tests/collection2.spec.js tests/collection3.spec.js tests/collection-look.spec.js tests/collection-strip.spec.js NOTES-COLLECTION-V1.md NOTES-COLLECTION-V2.md NOTES-COLLECTION-V3.md NOTES-COLLECTION-D1.md NOTES-COLLECTION-D2.md NOTES-COLLECTION-D3.md deploy-collection-v1.ps1 deploy-collection-v2.ps1 deploy-collection-v3.ps1 deploy-collection-d1.ps1 deploy-collection-d2.ps1 deploy-collection-d3.ps1 src/pixel/ui/video.js $extra; Check 'git add'
git commit -m "Library: My collection (Vetro) V1-V3 - collection, search, titles, calendar, stats, settings, player, frame search, manga from files, secret folder, sign-in and sync, AI comments, Audiobookshelf - in ClassMap's look, and Tapas strips that scroll"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare deploys it in a minute or two: open classmap.dev/library/collection/' -ForegroundColor Green
