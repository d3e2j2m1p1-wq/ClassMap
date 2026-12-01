# ClassMap Notes — Live board, Phase B2: class mode

Plan: "ClassMap Notes — live board plan" (Claude Doc), Phase B2. Two repos. These zips include
everything before them (B1 and Phase A), so they replace the earlier zips.

## What's in it
- **With a class** (Live board → start): up to 39 students join with the QR code from a phone or
  Chromebook. The relay makes a room for 40 when the host asks for it.
- **What guests can do**, now three choices (changeable any time): Edit the page · Add things, with my
  approval · **Sticky notes and stamps only** (a class starts here).
- **Waiting frame:** in "Sticky notes and stamps only", what students add waits together in one
  "Waiting for approval" frame beside the board. The Live board window lists "Ben added 1 thing" with
  Show / Reject / Approve, plus **Approve all** and **Reject all**. Approved things go back exactly where
  the student put them. **Approve everything as it comes** skips waiting.
- **Students' tools:** only Sticky note, Stamps and Emotes in the Class tools panel; a pen drawing is
  undone with a note why.
- **Lock the board:** students see "Ms. Ruiz locked the board" and keep only emotes.
- **Follow me:** students' screens follow the teacher's view (smoothly); each student has
  **Stop following** and can follow again.
- **Dot vote:** 1–5 dots each. Students tap sticky notes to place dots (tap again to take one back) and
  only see their own; the teacher sees "12 of 25 have voted". **Show results** puts a red circle with the
  count on each note, for everyone; **Clear the results** takes them off.
- **Fading cursors:** others' cursors fade after 5 seconds without moving.
- **Fewer relay messages:** students on the relay get the teacher's changes as one broadcast, locked
  with a board key each student got privately when let in.
- The Live board window scrolls on short screens, and each choice shows its explanation when picked.

## Files
ClassMap repo: `worker/index.js` (live rooms, now up to 40 when asked), `tests/live-relay.spec.js`
(4 tests), `NOTES-LIVE-B1.md`, `NOTES-LIVE-B2.md`, `deploy-live-b2-relay.ps1`.
Notes fork: `classmap/patches/0001-local-only.patch` (all of B1, Phase A and B2),
`classmap/tests/class.mjs` (new), `classmap/tests/live.mjs`, `classmap/tests/tools.mjs`,
`classmap/README.md`, `classmap/NOTES-LIVE-B1.md`, `classmap/NOTES-PHASE-A.md`, this note,
`deploy-notes-live-b2.ps1`. No new packages.

## Tested
- ClassMap: 255 of 256 browser tests (the 4 relay tests included; the one failure is the Slides
  present-mode screen-size test on Claude's newer test browser only).
- Notes: `class.mjs` 32/32, `live.mjs` 45/45, `tools.mjs` 37/37, and the gate test.

## Hand checks (after both deploys)
1. Computer: a whiteboard → Live board → With a class → Start. Two or three phones or Chromebooks scan
   the QR code and join; let them in.
2. On a phone: add a sticky note and a stamp; they land in the Waiting frame on the computer.
   Approve all: they go back where they were put.
3. Lock the board, then Follow me: pan on the computer; the phones follow; Stop following on one.
4. Make two sticky notes, start a 2-dot vote, vote on the phones, Show results, Clear the results.
5. At school: note in the Live board window how many students say Direct vs Through ClassMap.
