# ClassMap Notes live boards: the relay's live rooms (up to 40 people for a class).
# Run from the ClassMap repo folder after unzipping classmap-live-b2-relay.zip over it.
# Push this before the Notes change: Notes needs the live rooms.
$ErrorActionPreference = 'Stop'
npm run build
if ($LASTEXITCODE) { throw 'build failed' }
npx playwright test
if ($LASTEXITCODE) { throw 'some tests failed: nothing was committed' }
git add worker/index.js tests/live-relay.spec.js NOTES-LIVE-B1.md NOTES-LIVE-B2.md deploy-live-b2-relay.ps1
git commit -m "Relay: live rooms for ClassMap Notes (up to 40 for a class)"
git push
