# Site cleanup after Slides and Pixel retired

Builds on commit 7b3409d (Notes N9).

## What was checked
Every page people are pointed to was loaded the way a visitor sees it, in English and Spanish, on a computer
and a phone: the home page, the Apps page, the guides, contact, the seating chart maker page, Seating,
Notes and Library (with their menus and settings). Each was checked for Slides, Pixel, the old AFFiNE Notes,
and app counts. The apps themselves were already clean. What was left:

## Fixed
- **The home page's panels were numbered 02 to 05.** They started at 02 because the first number used to
  belong to a panel that's gone. They're now 01 Seating charts, 02 Notes, 03 Library and 04 Privacy.
- **The footers** on the home and Apps pages now read "seating charts, notes with a live whiteboard, and a
  library" in both languages. The Apps page footer also gets "Free seating chart maker", like the home page.
- **The privacy policy** (English and Spanish, now dated January 1, 2027):
  - The seven Slides sections (embeds, photos, recording, templates, downloads, presenting, the AI helper)
    were in the middle of the policy. They're now together in one section near the end, "ClassMap Slides
    (leaving ClassMap)", which says Slides still works for people who already have decks until it's taken
    down. They stay because, while Slides works, the policy has to say what it does with your data.
  - Send to Slides (gone since the Slides retirement) and ClassMap Pixel are no longer mentioned. From
    ClassMap is now described as being in Notes and Library.
  - The AI helper's section keeps its address (#ai-helper), because the Slides guide links to it.
- **The site's offline worker** had an out-of-date comment saying it leaves /notes alone.

## Tests
- **`tests/site-cleanup.spec.js`** (new, 4 tests):
  - no page people are pointed to mentions Slides, Pixel, AFFiNE or "five/four tools", in English or in
    Spanish (11 pages each);
  - the home page's panels are 01 to 04, and the footers name the three apps;
  - the privacy policy has Slides in one section after Notes, with no Send to Slides and no Pixel, in both languages.
- **`tests/phone-site.spec.js`:** the phone home "row of cards" test has failed now and then for a while,
  and it did again here.
  - It jumps to the row instead of scrolling smoothly, and goes straight to the second card. With three
    cards, a partial swipe could snap to the last one.
  - It checks that the last card is in view across the row. It used to check up and down, and tapping a dot
    can scroll the page itself.
  - The file passed 3 times in a row.

## Left for the full Slides and Pixel removal (in a few months)
- The Slides guide (unlisted, with its "leaving" notice) and the Slides section of the privacy policy.
- Unused code: the old Slides and Pixel demos (`src/site/demos/slides.js`, `pixel.js`), their home-page
  strings, and the catalog's Slides and Pixel parts.
