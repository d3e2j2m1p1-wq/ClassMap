# ClassMap on phones, batch 4: the website (P6)

Builds on everything since 7db9e7d, phone batches 1 to 3 included; this zip carries all of it. This
is the last batch of the plan ("ClassMap on phones: execution plan", the doc).

## Make it yours (760 px wide or less)

- Comes up from the bottom, full width, with a handle line on top.
- Language and theme come first. Appearance, Motion, Seasonal looks and "What do you call them?"
  sit under **More choices** (in Spanish: Más opciones).
- **Skip and Done stay at the bottom, always in view.** Before, Done was below the screen.
- Every button is 44 px.

## Home page

- The five apps are **one row of cards you swipe**. Each card snaps into place; dots under the row show
  which card you're on, and a tap on a dot takes you to that card. Each card has its picture, name,
  headline, one line, Try it, Open and Read the guide.
- The five little app tiles under "What is ClassMap" are hidden on phones.
- The page went from about **9.3 screens to 5.2**.
- **The top bar gets slimmer** while you scroll down and full size again when you scroll up.
- **The back-to-top wren** only shows while you scroll up, so it no longer sits on the cards.

## Apps page (hub and spoke)

- A **grid of app tiles**: Seating across the top (Start here), the other four two across. Each has
  its icon, name, one line, Open and **Try it here**.
- Try it here, or a tap on the tile, opens that app's demo **full screen** with ✕ at the top. ✕, or the
  phone's Back, returns to the tiles, and you stay on the page.
- A demo only starts when it's opened, so the page loads faster on a phone.
- The home page's "Try it" links (apps/#notes…) open that demo full screen.
- The page went from about 4.8 screens to 2.

On a computer nothing changes (a test checks it).

## One change from the plan

The plan said the home page's app pictures would become phone screenshots. They stay the **live
demos**: those follow the language, the theme and dark mode and always match the apps, and screenshots
would show English to Spanish visitors and go out of date with each change.

## Tests

- `tests/phone-site.spec.js` (6): the sheet and Done in view, the swipe row and dots, the slim top bar
  and wren, the tiles and full-screen demos (✕ and Back), Spanish, and the computer unchanged.
- `tests/apps.spec.js`: the phone part now opens a tile full screen.
- `tests/share.spec.js`: the dark-mode flip test allows for one slow frame (it failed twice on a busy
  machine while still flipping well before the end).
