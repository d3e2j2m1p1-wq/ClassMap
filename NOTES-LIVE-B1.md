# ClassMap Notes — Live board, Phase B1 (first step)

Plan: "ClassMap Notes — live board plan" (Claude Doc). This step builds the core of B1 in two repos.

## What's in it
- **Live board** (the people button at the top of any page, next to Send): the host picks **With other
  people** (their name, and whether guests keep a copy) or **My devices**, then gets a code, a QR code
  and a link (`classmap.dev/notes/#live=CODE`). Up to 4 guests join.
- **Letting people in:** each guest types a name; both screens show the same two check words, and the
  host taps **Let in** (or **No**).
- **Live editing:** whole page on joining, then every change both ways; the host passes each guest's
  changes on to the others. Works in page mode and on the whiteboard.
- **Named cursors** on the whiteboard (AFFiNE's own cursor drawing, now fed by our connection), and
  selections.
- **Pictures and files** on the page are sent to whoever doesn't have them yet.
- **Direct first:** devices connect directly (WebRTC). When a network blocks that, the page goes
  locked through ClassMap's relay. The host's list shows each person as Direct or Through ClassMap.
  Cursors and changes are bundled: at most 10 a second directly, 4 through the relay.
- **Dropped connections:** a guest that loses touch sees a note over the page (no editing until it's
  back) and reconnects by itself. If the host's connection drops, guests wait a minute for it.
- **Ending:** End live board; guests' copies are deleted unless the host let them keep one (My
  devices always keeps). Guests can Leave. A badge in the corner shows the board is live.
- **Relay** (`worker/index.js`): live rooms (`?kind=live`): one host and up to 4 guests, 2 hours at
  most; it reads only who each message is for, never the message.

Not in this step (next): **Send for approval** mode and **offline edits as an overlay** for the host
to approve. Until then a guest can't edit while disconnected, so nothing merges silently.

## Files
ClassMap repo: `worker/index.js`, `tests/live-relay.spec.js` (new), this note, `deploy-live-b1-relay.ps1`.
Notes fork (AFFiNE): `classmap/patches/0001-local-only.patch` (adds `live-link.ts`, `live-session.ts`,
`live-dialog.tsx`; small changes to `classmap-extras.tsx`, `transfer.ts`, `detail-page-header.tsx`,
`local-only.ts`), `classmap/tests/live.mjs` (new), `classmap/README.md`, `deploy-notes-live-b1.ps1`.
No new packages.

## Tested
- ClassMap: 254 of 255 browser tests pass, with 3 new relay tests. The one failure is the Slides
  present-mode screen-size test, and only on Claude's newer test browser; it passes on yours.
- Notes: the gate test passes, and `classmap/tests/live.mjs` (host + 2 guests, one forced through
  the relay) passes 22 of 22 checks: check words, page and drawings both ways, a picture, named
  cursors, the host passing changes on, leaving, ending and deleting the guest's copy.

## Hand checks (after both deploys)
1. Computer: classmap.dev/notes → a page → whiteboard → people button → With other people → Start.
2. iPad: scan the QR code → type a name → Join. Compare the check words → Let in on the computer.
3. Draw on each device; watch the other's named cursor. Add a picture on one.
4. In the computer's Live board window, see whether the iPad says Direct or Through ClassMap
   (try at school too).
5. Lock the iPad for a minute, unlock it: a note shows while it reconnects, then it carries on.
6. End live board on the computer: the iPad says it ended and its copy is gone.
7. Try My devices the same way: the iPad keeps its copy.
