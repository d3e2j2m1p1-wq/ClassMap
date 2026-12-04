# Slides phase 15: live Q&A and reactions, zoom, rehearsal, play by itself, teleprompter

Roadmap push 7 of 13. Rebuilt from scratch (nothing copied from HyCanvas or Doory). Laser, spotlight, drawing and per-slide auto-advance were already in Present; this adds the rest.

## What's new
- **Questions and reactions** (Present bar, or Q). A panel shows a QR code and a code; students open `classmap.dev/slides/#ask=CODE` on any device.
  - Students tap reactions (👍 ❤️ 🎉 😮 🤔 👏), which float up on the big screen. They can ask questions (a name is optional) and vote "me too" on others' questions.
  - The teacher sees the questions sorted by votes and can **Show** one big on the screen, mark it **Answered**, or **Copy the questions**. Questions and Reactions can each be turned off.
  - Students see which slide is showing.
  - It uses the relay's live rooms (up to 40 people). Each device and the computer agree on a key, so the relay only ever carries locked messages (a test checks that a question's words never appear on the wire).
  - Limits: one question per student every 5 seconds, 10 each at most, 280 characters; one reaction per student every 0.7 seconds.
  - Questions live only in the presenting computer's memory and are gone when the show ends.
- **Zoom in on a spot** (Present bar, or Z): click a spot to zoom in 2.2×, click again to zoom out.
- **Rehearse timings** (deck menu): present with a timer (this slide / total / pause). At the end, a table of times; **Keep these timings** sets each slide's auto-advance (slides you skipped stay on a click). The Animate panel shows any time now, not only its usual list.
- **Play by itself** (deck menu): a self-running show for a hallway screen or an open house. Pick a time for each slide (slides with their own time keep it), and whether to start again after the last slide. Animation steps play too, the bar stays out of the way, and Escape stops.
- **Teleprompter** (presenter view): the notes, big on black, scrolling by themselves.
  - ↑ ↓ or − + change the speed; S or Space stops and starts; A− A+ change the size.
  - **Mirror** is for a glass prompter. The settings are remembered.
  - It follows the slides, from the presentation or from → ←.
- Privacy page: questions and reactions, teleprompter and rehearsal.
- Spanish for every new label.

## Files
- New: `src/slides/audience.js`, `tests/slides-live.spec.js`
- Changed: `src/slides/present.js`, `presenter.js`, `editor.js`, `motionpanel.js`, `main.js`, `slides.css`, `es.js`, `privacy/index.html`

## Deploy
Unzip over the repo, then run `deploy-slides-phase15.ps1`. No new packages; the relay (worker) is unchanged.
