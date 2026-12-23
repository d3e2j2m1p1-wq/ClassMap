# The new ClassMap Notes, N5: live boards

Plan: "ClassMap Notes plan" (Claude Doc), phase N5. Still at the hidden address `/new-notes/`. The join page is
`/new-notes/join/` until N8. (`/notes/join` would go to the AFFiNE fork while it still has `classmap.dev/notes*`.)

**Done when:** a phone and a laptop draw on one board, and the relay kept nothing.

## What's in it
- **Going live.** Open a board, then tap the **people button** by its name and choose **Go live**. You pick:
  - **Who's joining:** other people (up to 4) or a class (up to 39).
  - **Your name**, which guests see.
  - **What guests can do.**
  - Whether guests can keep a copy when it ends.
- **The panel** sits beside the board on a computer and at the bottom on a phone. It shows:
  - the QR code, the address and the code, with **Copy the link** and **Show it big** (for a projector);
  - who's **asking to join**, with their two check words, plus **Let in**, **No** and **Let everyone in**;
  - who's **on the board**, marked **Direct**, **Through ClassMap** or **Away**, with a button to take them off;
  - what's **waiting for approval**, with **Approve** and **Reject** for each person, or for everyone at once;
  - the choices for what guests can do. For a class there are also **Lock the board** and **Follow me**;
  - **End live board**.
  The button's badge counts people asking to join and frames waiting for approval.
- **The join page** (`/new-notes/join/#CODE`, which is where the QR code goes):
  - A guest types or checks the code, adds their name, and waits. Both screens show the same two check words.
  - There's nothing to install and no account. The page has an English/Spanish switch.
  - The guest's copy of the board lives only in that page's memory.
- **What guests can do:**
  - **Edit the board:** their changes go straight in.
  - **Add things, with my approval** (the default; Settings can change it): what they add waits in a frame named
    after them, for example "Ben · waiting for approval". It has Approve and Reject right on the frame. They can
    change their own waiting things, but nothing already there. A note tells them why.
  - **Sticky notes only, with my approval:** what a class starts with. Students get only Select and Sticky note.
- **Offline:** a guest who loses the connection sees a yellow note and can keep adding things. When they're back,
  those things reach the host in an "added offline · waiting for approval" frame, even when everyone can edit.
- **Cursors:** everyone's pointer shows with their name, and fades after 5 seconds. Settings has a switch for
  showing them on your own screen.
- **Class mode:**
  - **Lock the board:** students keep watching but can't change anything.
  - **Follow me:** students' screens zoom and scroll with the teacher's. Each student has **Stop following**.
- **Ending:**
  - The board stays on the host's note. Anything still waiting stays in its frame, and you can approve it later.
  - Guests see that it ended. If the host allowed it, they get **Keep a copy**, which puts the board into Notes on
    their device without anything still waiting.
  - The code stops working.
  - Leaving the board's screen also ends the live board.
- **Settings → Boards and live:** "On a live board, guests can" (with my approval, or edit) and "Show where
  others are pointing".
- **Fixed on the way:** on a phone, a long board name pushed ⋯ off the screen.

## How it works
- **The connection:**
  - The relay (`worker/index.js`) is unchanged. It's the same live room the AFFiNE fork's live boards use.
  - Each guest and the host agree on a key between themselves (ECDH), check words and all.
  - They connect directly (WebRTC) when the network allows it, and otherwise go through the relay, locked with
    AES-GCM. The relay only reads who each message is for and stores nothing.
  - For guests on the relay, the host sends one message for all of them, locked with a board key.
  - Code: `src/notes/live/link.js`, a plain-JavaScript port of the fork's `live-link.ts`.
- **Keeping in step** (`session.js`):
  - Yjs updates, bundled at most 10 times a second (4 through the relay).
  - Every 10 seconds, both sides compare state vectors and send each other anything missing. A message lost while
    someone switched between Direct and Through ClassMap gets repaired that way.
- **What guests get:** the host shows a live copy that holds only the board. Its changes are written into the note
  as they happen. A page flipped from the board shares the note, but none of the page goes to guests.
- **The rules** (`rules.js`, tested in Node):
  - The host's device checks every change a guest sends and puts back what they weren't allowed to change.
  - New items get the guest's name and, where needed, `wait` and `off`.
  - Pictures go to whoever is missing them, and only pictures of that note.

## Files
- New:
  - `new-notes/join/index.html`
  - `src/notes/join.js`
  - `src/notes/live/link.js`, `session.js`, `rules.js` and `hostui.js`
  - `tests/notes-n5.spec.js` (7 tests)
  - `unit/notes/live.test.js` (8 tests)
  - this file and `deploy-notes-n5.ps1`
- Changed:
  - `src/notes/boardview.js` (the live hooks, waiting frames, cursors, the guest view; the page editor now loads
    only when you flip)
  - `store.js` (a picture can keep its id)
  - `prefs.js` and `settings.js` (Boards and live)
  - `ui.js` (the people icon)
  - `notes.css` and `es.js` (all the new phrases)
  - `vite.config.js` (the join page)
  - `public/sw.js` (the join page's offline fallback)
  - `README.md`
  - `tests/notes-n3.spec.js` (the new settings group)
- No new packages: `qrcode-generator` and `yjs` were already there.

## Tested here
- All 7 live-board tests pass, three times in a row. They cover:
  - a laptop and a phone through ClassMap: check words, approval, the blocked note, cursors, Edit, both drawing;
  - direct first;
  - offline additions;
  - a class: sticky notes only, Let everyone in, Lock, Follow me;
  - ending: keep a copy, the dead code, a check that the relay's room code has no storage;
  - the join page on a phone in Spanish;
  - the settings.
- All Notes tests (N0–N5) and the relay tests pass: 61 in all. 129 unit tests pass.
- In the Direct test this browser may land on Through ClassMap, so the test accepts either. Watch which one you get
  at school.

## Hand checks (after the deploy)
1. Laptop: classmap.dev/new-notes/ → New → New board… → KWL chart → people button → Go live (your name, Start).
2. Phone: scan the QR code, type a name, then Join. Compare the two words, and tap Let in on the laptop.
3. Phone: add a sticky note. It waits in a frame on the laptop. Approve it on the frame.
4. Phone: try to move one of the laptop's notes. It won't move, and a note says why.
5. Move the mouse on the laptop: the phone shows "your name". Then switch to Edit the board and draw on both.
6. Phone: turn the Wi-Fi off, add a note, and turn it back on. It arrives as "added offline".
7. End live board. The phone says it ended. Try Keep a copy (tick "Guests can keep a copy" first).
8. A class: go live → A class, have two devices join, then try Let everyone in, Lock the board and Follow me (zoom
   on the laptop).
9. At school: does the panel say Direct or Through ClassMap?
