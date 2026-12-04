# Slides phase 20: the video editor

A timeline editor for videos on slides and for recordings.

## Where it is
- Pick a video on a slide, then **Edit** in the toolbar (or Edit... in its menu).
- After **Record yourself presenting**: the "Your recording" window has a new **Edit...** button.
  When you're done, it comes back to that window with the shorter video to download.

## What it does
- A preview with play and pause, and a timeline of clips with little pictures from the video.
- **Split** (S) cuts the clip in two where the red line is. **Delete clip** (Delete) takes one out.
- Drag a clip's edges to trim it. Drag a clip to move it, or use the arrow buttons.
- **Add a video** joins another video on the end.
- For each clip: speed (0.5x to 2x), **No sound in this clip**, and words over it (top, middle or bottom).
- Undo and redo inside the editor. Space plays, arrow keys move the line (Shift for 5 seconds).
- **Done** makes the new video right here. It plays through once while it's made (MP4 in Chrome and
  Safari, WebM elsewhere). **Download** saves a copy without changing the slide.
- The original video is kept. Edit again starts from the original with the same clips, so nothing is
  lost. Backups and Send include the original too.

## Privacy
Nothing is uploaded. The video is made in the browser, on this device.

## Files
- New: `src/slides/videoedit.js`, `tests/slides-videoedit.spec.js` (5 tests)
- Changed in `src/slides/`: editor.js, blockdata.js, record.js, es.js, slides.css

## Deploy
```
cd C:\Users\D3E2J\ClassMap-repo
Expand-Archive -Path "$env:USERPROFILE\Downloads\classmap-slides-phase20.zip" -DestinationPath . -Force
.\deploy-slides-phase20.ps1
```
If a test fails that isn't about Slides (site back-to-top, paint, pixel), run `.\deploy-slides-phase20.ps1 -Retry`.
