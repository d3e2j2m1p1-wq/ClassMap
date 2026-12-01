# ClassMap Notes Live board, B1: the relay's live rooms. Run from the ClassMap repo folder after unzipping
# classmap-live-b1-relay.zip over it. Push this before the Notes change: Notes needs the live rooms.
$ErrorActionPreference = 'Stop'
npm run build
if ($LASTEXITCODE) { throw 'build failed' }
npx playwright test
if ($LASTEXITCODE) { throw 'some tests failed: nothing was committed' }
git add -A
git commit -m "Relay: live rooms for ClassMap Notes live boards"
git push
