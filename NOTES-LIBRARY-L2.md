# ClassMap Library - Phase L2: checkouts and reading logs

Plan: "Vetro in ClassMap - merge plan" (Claude Doc), Phase L2. ClassMap repo only. Builds on L1
(already live at classmap.dev/library).

## What's in it
- **Three tabs**: Shelves, Checked out (with a count; red when something is late), Readers.
- **Check out in three taps**: tap a book, Check out, tap the student's name. Names come from the
  seating chart's classes on this device (short and unique: "Mia R.", "Mia C."); the class is
  remembered. A student who already has a copy shows dashed. **Someone else** lends to a typed name
  (or when there are no classes yet). **Due back in** 1-4 weeks (2 by default, remembered).
- A book's page shows "2 of 3 on the shelf" and who has each copy, with Return. When every copy
  is out the book gets an **All out** ribbon on the shelf.
- **Checked out** tab: Late (in red, "3 days late"), Due in the next week, Later; one class or all;
  **Print the list** for reminder notes.
- **Return** asks, optionally, whether the student finished it and how many stars; that goes in
  their reading log.
- **Readers** tab: each student in a class with what they have now, books finished, and pages and
  minutes this month. Tap a student for their page: books they have (Return), **Try next**
  (up to 5 suggestions with the reason, each with Check out), and their **reading log** (book from
  the library or any title, date, pages, minutes, stars, finished; delete an entry).
- **Try next** is simple rules, no AI: the level they've been reading (or one up), books that
  classmates who finished the same books finished, and the genres they finished; only books with a
  copy on the shelf that they haven't read or borrowed.
- **Students who leave the class** keep their checkouts and logs under their name ("left the
  class"); renamed students show their new name.
- Deleting a book marks its checkouts returned; logs keep its title.
- The backup file now carries checkouts and reading logs too.
- Privacy page: the Library section now covers checkouts, logs and suggestions.
- English and Spanish, light and dark, phones, keyboard (the tabs work with the arrow keys).

## Files
New: src/library/common.js (shared helpers, moved out of main.js), classes.js, loans.js,
readers.js, suggest.js, tests/library2.spec.js, this note, deploy-library-l2.ps1.
Changed: src/library/main.js, store.js (database version 2: loans, logs), es.js, library.css,
privacy/index.html. No new packages.

## Tested
- tests/library2.spec.js: 7 tests (three-tap checkout, all copies out, the Checked out tab with
  late books and class filter, return with a log entry, a student who left the class, a renamed
  student, readers and logs and Try next, lending to a typed name, backup with loans and logs,
  Spanish with no untranslated words). tests/library.spec.js (L1): 12, still passing.
- Full suite: 274 of 275 (the same Slides screen-size test that fails only on Claude's newer
  test browser).

## Hand checks after deploying
1. With a class in Seating charts: open Library, tap a book, Check out, tap a name.
2. Checked out tab: the book is there with its due date; Return it and tick Finished.
3. Readers tab: open that student and look at Try next.
