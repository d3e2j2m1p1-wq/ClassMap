# Slides phase 21: accessibility tools

## Contrast checker (in Deck check)
- **Words that are hard to read**: each slide is drawn without its words, and the colours really
  behind each line are measured. So colour boxes, gradients and pictures behind words all count.
- It uses the WCAG AA rule: 4.5:1, or 3:1 for big or bold words. Each finding says the contrast it
  found, what the words need, and which words.
- **Make the words readable** turns that block's words black or white, whichever reads better on
  what's behind them. It's one Undo step.
- A test checks that every built-in theme passes on a plain slide.

## Reading order (freeform slides)
- Screen readers and the Tab key now go through a freeform slide in reading order. Layers still
  decide what's in front. Until you set an order, it's the layer order, as before.
- **Reading order** (bottom right, next to Rulers) shows numbers on the slide and opens a list:
  move things earlier or later, **Top to bottom**, or **Same as the layers**. Also in the deck menu.
- Deck check finds **Slides that may be read in the wrong order** and fixes them with
  **Read top to bottom**.
- Slide copies keep their order. Present mode and the web page follow it.

## High contrast
- While presenting: the new button, or **C**. White and yellow words on black, plain backgrounds,
  outlined boxes and shapes, light-blue underlined links. Pictures stay as they are.
- This device remembers the choice. It starts on by itself when the computer asks for more contrast.
- **High contrast** (bottom right) previews it while editing. The deck doesn't change.

## Files
- New: `src/slides/readorder.js`, `tests/slides-access.spec.js` (5 tests)
- Changed in `src/slides/`: deckcheck.js, editor.js, present.js, render.js, model.js, style.js,
  es.js, slides.css

## Deploy
```
cd C:\Users\D3E2J\ClassMap-repo
Expand-Archive -Path "$env:USERPROFILE\Downloads\classmap-slides-phase21.zip" -DestinationPath . -Force
.\deploy-slides-phase21.ps1
```
If a test fails that isn't about Slides (site back-to-top, paint, pixel), run `.\deploy-slides-phase21.ps1 -Retry`.
