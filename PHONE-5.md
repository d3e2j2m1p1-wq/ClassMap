# ClassMap on phones, batch 5: Seating's home screen, and the privacy diagram

From your screenshots. Builds on everything since 7db9e7d (phone batches 1 to 4 included); this zip
carries all of it, so it's the only ClassMap zip to deploy.

## Seating's home screen on a phone (760 px wide or less, once there is a class)

- **Your classes slide in from the left.** The button at the top left shows the open class: ☰ 6C.
  Tap it for the panel with every class and its count, and "New class name… / Add" at the bottom.
  Tap a class to open it (the panel closes), or tap outside, swipe it left or press Escape.
- **The class's header is one slim row:** ☰ 6C · ⋯ · ＋ New chart. Before it was three rows.
  ⋯ has Send class (it says list, team… in your own words) and Ask ClassMap.
- **Charts, Roster, Rules and Tools are the tab bar at the bottom**, like inside a chart, with the
  sliding pill.
- **A chart card has one ⋯** instead of four buttons on its picture: Send chart, Send chart to Slides
  or Notes, Copy to today, Delete chart (in red, last).
- **The red chat bubble is gone from the home screen on phones.** Ask ClassMap is in ⚙ and in the
  class's ⋯. (Inside a chart it was already in ⋯.)
- The "send it" card steps aside while a sheet or the classes panel is open.
- The hidden date box on a chart card is 16 px, so Safari doesn't zoom in when you change a date.
- Spanish: the month headings ("Diciembre", "Actual") were still English; now they're Spanish.

Someone with no classes yet still sees the welcome first, as before. On a computer nothing changes.

## The privacy diagram on the home page

On phones it's now one row, like on a computer: Our servers ✕ · This device → Your Google Drive.
Before, the boxes stacked while the arrows still pointed sideways at nothing.

## Tests

- `tests/phone-home.spec.js` (6): the slim header and the tabs at the bottom, the classes panel
  (open, close four ways, switch, add), the card's ⋯ (copy to today), the class's ⋯ (Ask ClassMap),
  Spanish with your own words, and the computer unchanged.
- `tests/phone-site.spec.js`: the privacy diagram is one row.
- `tests/appbar.spec.js`, `tests/mobile.spec.js`: on phones the bubble is in ⚙ on the home screen.
