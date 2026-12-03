# Seating refresh (push 3)

## What changed
- **Header:** the home screen's header is the same slim band as Slides and Pixel: the wren, ClassMap and a
  handwritten "Seating", links to Notes, Slides, Library and Pixel, then Send, your account, the Google G,
  the language, the gear menu and the lens. The flowers are gone, and so is the long subtitle.
- **Send at the top:** one Send button (Send or Receive inside). The big red card and the "Got a code?" box
  in the sidebar are gone. The receive instructions now say "Send -> Receive at the top".
- **Line icons:** the class tabs, Send class, New chart, the chart editor's buttons (Undo, Redo, Print,
  Present, Send, Home, More), Auto-Assign, Class, Attendance and Points use line icons instead of emoji.
- **Chart cards:** a small picture of the room on each card (seats filled where someone sits); the date
  reads as words ("Wed, Dec 2") and still opens the date picker when tapped.
- **Themes:** Seating uses the website's Make it yours themes (ClassMap, Studio, Dusk, Grove), light and
  dark. Pick one in the gear menu or on the website; it's one setting for both.
- **Backup reminder:** no more banner. An amber dot on the gear and a note at the top of its menu, with
  Back up now and Later. Not shown at all when Drive saving is on.
- **Save as picture** in the Auto-Assign panel (replaces the "take a screenshot" tip): a PNG of the chart
  with the class name and date. Made on the device; nothing is sent anywhere.
- **Phones:** someone new sees the welcome first, then the class list. The header fits a 360px phone.
- **Website:** the Seating demo has the same line icons and a Save as picture button; the Make it yours
  note says themes now work in Seating too.

## Files
- New: `src/ui/icons.js`, `src/ui/themes.js`, `src/styles/refresh.css`, `src/styles/themes.css`,
  `src/landing/chartPreview.js`, `tests/seating-refresh.spec.js`
- Changed: `app/index.html`, `src/main.js`, `src/landing/charts.js`, `src/landing/welcome.js`,
  `src/editor/present.js`, `src/assign/attendanceMode.js`, `src/assign/participationMode.js`,
  `src/share/shareUI.js`, `src/share/transfer.js`, `src/ai/help.js`, `src/i18n/es.js`,
  `src/library/es.js`, `src/slides/es.js`, `src/site/strings.js`, `src/site/demos/seating.js`,
  `src/site/demos/demos.css`
- Tests updated: `tests/share.spec.js`, `tests/spanish.spec.js`, `tests/app.spec.js`, `tests/pixel-share.spec.js`
