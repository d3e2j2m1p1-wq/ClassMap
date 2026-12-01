# ClassMap Notes — Live board, Phase B1 (complete)

Plan: "ClassMap Notes — live board plan" (Claude Doc). B1 is built across two repos. These zips
replace the earlier B1 zips; if you already unzipped those, unzip these over them.

## What's in it
- **Live board** (the people button at the top of any page, next to Send): the host picks **With other
  people** (their name, what guests can do, and whether guests keep a copy) or **My devices**, then gets
  a code, a QR code and a link (`classmap.dev/notes/#live=CODE`). Up to 4 guests join.
- **Letting people in:** each guest types a name; both screens show the same two check words, and the
  host taps **Let in** (or **No**).
- **Live editing:** whole page on joining, then every change both ways; the host passes each guest's
  changes on to the others. Works in page mode and on the whiteboard.
- **Named cursors** on the whiteboard, and selections.
- **Pictures and files** on the page are sent to whoever doesn't have them yet.
- **What guests can do** (host's choice, changeable any time in the Live board window):
  - **Edit the page:** their changes go straight in.
  - **Add things, with my approval:** guests can add drawings, shapes, notes, pictures, and change what
    they added, but can't select, move, erase or delete what was already there (a note tells them why).
    What they add lands in a frame named after them, "Ben · waiting for approval", that everyone sees.
    The host can move the frame (its contents go with it), and in the Live board window sees
    "Ben added 2 things" with **Show**, **Approve** (the frame goes, the things stay) and **Reject**
    (both go). The corner badge counts what's waiting.
- **Offline:** a guest who loses the connection sees a yellow note at the top and can keep adding
  things (only adding, like approval mode). When they're back, those additions reach the host in a
  frame, "Ben · added offline · waiting for approval", even when everyone else can edit. They come back
  in on their own, without being let in again, for up to 10 minutes.
- **Direct first:** devices connect directly (WebRTC). When a network blocks that, the page goes
  locked through ClassMap's relay. The host's list shows each person as Direct or Through ClassMap.
- **Ending:** End live board; guests' copies are deleted unless the host let them keep one (My
  devices always keeps). Guests can Leave. If the host's connection drops, guests wait a minute.
- **Relay** (`worker/index.js`): live rooms (`?kind=live`): one host and up to 4 guests, 2 hours at
  most; it reads only who each message is for, never the message.

## Files
ClassMap repo: `worker/index.js`, `tests/live-relay.spec.js` (new), this note, `deploy-live-b1-relay.ps1`.
Notes fork (AFFiNE): `classmap/patches/0001-local-only.patch` (adds `live-link.ts`, `live-session.ts`,
`live-approval.ts`, `live-dialog.tsx`; small changes to `classmap-extras.tsx`, `transfer.ts`,
`detail-page-header.tsx`, `local-only.ts`), `classmap/tests/live.mjs` (new), `classmap/README.md`,
`classmap/NOTES-LIVE-B1.md`, `deploy-notes-live-b1.ps1`. No new packages.

## Tested
- ClassMap: 254 of 255 browser tests pass, with 3 new relay tests. The one failure is the Slides
  present-mode screen-size test, and only on Claude's newer test browser; it passes on yours.
- Notes: the gate test passes, and `classmap/tests/live.mjs` (host + 2 guests, one forced through the
  relay) passes 42 of 42 checks, twice in a row: joining, check words, drawings both ways, a picture,
  named cursors, approval mode (waiting frame, a blocked delete and its note, Approve, Reject, switching
  back), a guest going offline (blocked delete, adding, reconnecting, the "added offline" frame),
  leaving, ending and deleting the guest's copy.

## Hand checks (after both deploys)
1. Computer: classmap.dev/notes → a page → whiteboard → people button → With other people → Start.
2. iPad: scan the QR code → type a name → Join. Compare the check words → Let in on the computer.
3. Draw on each device; watch the other's named cursor. Add a picture on one.
4. Switch to **Add things, with my approval**. Draw on the iPad: it waits in a frame. Try to move or
   erase the computer's drawing on the iPad: it won't. Move the frame on the computer, then Approve;
   draw again and Reject.
5. Turn the iPad's Wi-Fi off, draw something, turn it back on: it reaches the computer as "added offline".
6. See whether the iPad says Direct or Through ClassMap (try at school too).
7. End live board on the computer: the iPad says it ended and its copy is gone.
8. Try My devices the same way: the iPad keeps its copy.
