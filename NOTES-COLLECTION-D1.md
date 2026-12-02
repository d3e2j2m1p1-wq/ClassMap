# ClassMap Library - My collection, D1: ClassMap's look

This includes V1, V2 and V3 (not pushed yet). It restyles My collection after the example
you sent, in ClassMap's colours and name.

## What changed
- **The frame**: one big glass frame on a deep teal background, with the blurred cover of the
  title in the feature card glowing behind it. A pill menu sits on its top edge (Collection,
  Search, Books, Calendar, Statistics); a column of round buttons on its left edge (Home, Search,
  Secret Vault, Settings, light/dark, and your account when sign-in is on).
- **ClassMap's name and colours**: the wren and "ClassMap" with "My collection" in Caveat, and the
  Classroom | My collection switch, inside the frame. Vetro's orange is gone: teal on light,
  aqua on dark, coral for hearts, cream round buttons. Nunito everywhere.
- **Home**: "Keep going" cards (notched at the top, fanned out, with a cream play button), a list
  with round heart and menu buttons and a progress bar per title, and the big feature card on the
  right: cover, status, title, rating, progress, and shuffle / previous / open / next / secret.
  Picking a row puts it in the feature card; the title's name opens its page.
- **Phones**: no frame; the feature card on top, then the cards and the list, and the floating dock.
- **Title pages**: the notched cover card and ClassMap's drawn cover when there's no picture.
- **Sign-in page**: ClassMap's wren and wordmark instead of Vetro's mascot.
- "Vetro" is gone from what people see (settings, notifications, share cards). Light mode works too.
- Removed: the old ClassMap bar above the app (now inside the frame), and the "Favorites strip"
  setting (favorites are hearts in the list now).

## Files
- New: src/collection/components/collection/ClassMapCards.tsx, tests/collection-look.spec.js (3).
- Rewritten: components/layout/AppShell.tsx, pages/home.tsx; globals.css and tailwind.config.cjs
  (ClassMap colours as variables).
- Changed: main.tsx, pages/login.tsx, settings.tsx, stats.tsx, title-id.tsx, a few components
  (wording); tests collection/collection2/collection3 (the new menus).
- Removed: src/collection/ClassMapBar.tsx.
