# Slides phase 14: present and record, video and GIF

Roadmap push 6 of 13. Rebuilt from scratch (nothing copied from HyCanvas or Doory).

## What's new
- **Record yourself presenting** (deck menu, or a tile in Share). Choose microphone and/or camera, then present as usual.
  - The browser asks which tab to share; the window points you to this one. In Chrome and Edge only the slide area is recorded (Region Capture); elsewhere the whole tab is.
  - The camera shows as a round picture in the corner of the slide. Drag it anywhere.
  - A recording bar (top left) has a timer, Pause / Carry on and Stop recording. The Present bar hides while recording and shows when you point at it.
  - Escape, Stop, or the browser's "Stop sharing" all end the recording. Then **Your recording** lets you watch it and download it. Nothing is uploaded; it's an MP4 where the browser can make one, WebM otherwise.
  - If the tab share is refused, a message says so and you're back in the editor.
- **Video (MP4)** in Share. The slides play by themselves:
  - Each slide shows for the time you pick (3–15 s), or for its own auto-advance time.
  - Animation steps can show one after another (where things end up, not the movement), with a short cross-fade between slides.
  - 1920 × 1080 (or the deck's own shape), H.264 in MP4 via WebCodecs + mp4-muxer (MIT). Where H.264 can't be made, it's VP9/VP8 in WebM via webm-muxer (MIT).
  - A still slide is one frame held for its time, so a 20-slide deck is a small file and quick to make.
- **GIF** in Share: 800 px wide, looping, one frame per slide and step, with the same timing settings. Made with gifenc (MIT).
- Everything is made in this browser. Video and GIF have no sound.
- Spanish for every new label.

## Files
- New: `src/slides/record.js`, `src/slides/video.js`, `tests/slides-record.spec.js`
- Changed: `privacy/index.html` (a short section on recording), `package.json`, `package-lock.json` (mp4-muxer, webm-muxer, gifenc), `src/slides/present.js`, `editor.js`, `sharedlg.js`, `slides.css`, `es.js`

## Notes
- mp4-muxer and webm-muxer say their author has moved on to Mediabunny. Mediabunny is MPL-2.0, which isn't on our licence list, so we keep these two (MIT, they work as they are).

## Deploy
Unzip over the repo, then run `deploy-slides-phase14.ps1` (it runs `npm install` first for the new packages).
