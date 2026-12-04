# Slides phase 11: photo tools

Roadmap push 3 of 13. Rebuilt from scratch (nothing copied from HyCanvas or Doory).

## What's new
- **Photo** button on the picture toolbar opens the Style panel at the photo part:
  - **Crop**: As it is, Square, 4:3, 3:2, Wide, Tall; Zoom; Left and right / Up and down; Flip (left to right, upside down).
  - **Shape**: circle, rounded, soft square, arch, blob, heart, star, burst, hexagon, diamond, triangle, speech bubble. Round shapes make the crop square for you.
  - **Filters**: 12 (Original, Bright, Vivid, Warm, Cool, Vintage, Black and white, Noir, Sepia, Faded, Dramatic, Dreamy), each previewed on the picture itself. **Adjust**: brightness, contrast, saturation, warmth, fade, blur, vignette.
  - **Remove background**: U²-Net small (Apache 2.0) with onnxruntime-web (MIT), in a background worker in the browser. About 3 s; the model (4.6 MB) and engine (12 MB) download from classmap.dev the first time only.
  - **Make bigger and sharper**: 2× (up to 4096 px), smooth scaling plus a light sharpen; pixel art stays crisp.
  - **Put the original back**: the first picture is kept with the deck (`block.orig`), so it works after saving and in backups.
  - **Replace** from Your pictures or Free photos.
- **Pictures window** (Insert → Your pictures / Free photos):
  - **Your pictures**: every picture saved in this browser, newest first.
  - **Free photos**: Openverse, CC0 and public domain only, through ClassMap's worker (`/api/photos/search`, `/thumb/<id>`, `/full/<id>`). Only the search words leave the device. The worker checks the licence again before passing a photo on. The photo's title becomes its alt text, and where it came from shows in the Photo panel.
- Shown the same in Present, the presenter view, the web page export and PDF. In PowerPoint, a cropped, shaped or filtered picture goes in as a picture of how it looks.
- Fix from phase 10: picture fills (a shape filled with a photo) are now included in backups and .cmslides files.
- Privacy page: a new section for photo tools and free photos. Spanish for every new label.

## Files
- New: `src/slides/photo.js`, `photopanel.js`, `picturesdlg.js`, `stockphotos.js`, `bgremove.js`, `bgworker.js`, `public/ml/u2netp.onnx` (+ `README.txt` with source, licence and SHA-256), `tests/slides-photo.spec.js`
- Changed: `package.json`, `package-lock.json` (onnxruntime-web), `vite.config.js`, `worker/index.js`, `privacy/index.html`, `src/slides/blockdata.js`, `model.js`, `render.js`, `store.js`, `style.js`, `stylepanel.js`, `editor.js`, `export.js`, `slides.css`, `es.js`

## Deploy
Run the site fixes zip first if you haven't (this privacy page includes those changes too). Then unzip this over the repo and run `deploy-slides-phase11.ps1`.
