# ClassMap Slides — Phase 5: presenting and the classroom

Unzip over the repo (Phases 1–4 first), then run `deploy-slides-phase5.ps1`.
No new packages (the QR code uses `qrcode-generator`, already installed, MIT).

## What's new

**Present mode**
- Clickers work: → ↓ Space PageDown Enter go on; ← ↑ PageUp Backspace go back; Home/End. F5 no longer reloads.
- Type a slide number then Enter to jump. B or . = black screen, W or , = white screen (any key brings the slide back).
- Swipe or tap left/right on an iPad. Links, embeds and classroom blocks stay tappable.
- The bar shows a small peek of the next slide; it fades when the mouse is still.
- Laser pointer (L), spotlight (S), pen (D) with 5 colours, wipe (E). Drawing works with a finger, mouse or Apple Pencil (palm ignored while the Pencil draws) and stays on its own slide.

**Presenter view** (second window, same computer, BroadcastChannel — no internet)
- Current and next slide, speaker notes (A−/A+), elapsed timer with pause/reset, clock.
- Next/Back/Black/White from either window; both stay in step.
- Time on each slide, with last time's times for comparison (kept on the device).
- Opened alone, it's a rehearsal mode.

**Phone clicker**
- Code + QR on the computer; the phone opens `classmap.dev/slides/#clicker=CODE`.
- Same ECDH + AES-GCM lock as Send & receive; the computer must Allow after matching two check words.
- The phone shows slide number, title, next title and notes; big Back/Next under the thumb, plus Black/White/First.
- Reconnects by itself after the phone sleeps (same phone is allowed again without asking).

**Classroom blocks** (Insert → Classroom)
- Timer (chimes with the sound chosen in ClassMap's timer).
- Name picker: the real class from the seating charts on this device, skips students marked absent today, no repeats until everyone's had a turn. Or typed names.
- Today's seating chart (or the latest), with absent students dimmed. Always current when shown.
- Hands-up tally, review game board (categories × points, teams), flashcards (flip, next, shuffle).
- Bell ringer and exit ticket slides (with a timer).

## Relay change (worker/index.js)
- `?kind=clicker` rooms last up to 2 hours instead of 10 minutes, with a 64 KB message cap.
- A reconnecting clicker phone replaces its old connection instead of being refused.
- Normal Send & receive rooms are unchanged. The relay still stores nothing.
- Deploys with the site as usual (the worker serves both).

## Privacy page
New section: "ClassMap Slides: presenting and the phone clicker".

## Tests
6 new Slides tests (221 total in the repo, all passing): present keys and screen sizes, iPad swipe and pen, presenter view in step both ways, phone clicker over the real relay, classroom blocks with a seeded class and attendance, offline presenting.
