# Seating charts sync: nothing disappears any more

## The bug
- Restoring a backup (or importing a file) marked the device as "this copy replaces Google Drive".
- On its next sync it uploaded its copy over Drive's, without merging. The other device then took Drive's copy as it was, and its own lists were gone.

## What sync does now
- **It only adds and updates.** Nothing on either side disappears unless it was deleted on purpose (on a device, or by a choice in the window below).
- **A restored backup** no longer replaces Drive's copy. Its lists count as "changed now", so sync merges them.
- **When it asks:** it shows **"Sync found classes to check"**, and nothing changes until **Apply**. It asks in two cases:
  - two different lists have the same name (each device made its own "Period 3");
  - one list was changed on both devices since the last sync. On a device's first sync, that's any list whose two copies differ.
- **The choices for each one:**
  - **Merge** (recommended): everyone and every chart from both sides. People are matched by name, and Drive's charts move over with everyone still in their seats.
  - **Keep both classes** (same-name lists only): Drive's copy is renamed "Period 3 (Google Drive)", and it isn't asked about again.
  - **Use this device's class** or **Use Google Drive's class**: the other copy is set aside.
  - **Compare** shows who is only on one side, how many are on both, the rules that differ, and the charts on each side.
- **Each side shows** where it came from (the device name), when it last changed, and its counts of people and charts.
- **Not now** changes nothing. The Drive dot turns amber, and it asks again only when you tap the Drive button, never every time you go home. It also never asks while a chart is open.
- **Words:** the window uses your words for lists and people (Make it yours), and it's in Spanish too.

## The safety net: ⚙ → 🕘 Before sync
- Before a sync (or a restored backup) changes anything on this device, a copy of every list and chart is saved on the device: kept 30 days, at most 15 copies.
- **Bring back** removes nothing. Lists that are missing come back with their charts, and lists that changed come back as a copy named "Period 3 (Dec 7)".
- This device's name ("Laptop", "iPad"…) can be changed there. It starts as a guess from the browser.

## Getting back what was already lost
- Google Drive keeps older versions of a file for about 30 days.
- On drive.google.com, find **ClassMap data.json**, then right-click → **Manage versions** (or File information → Versions), and download one from before the loss.
- In Seating, ⚙ → **Restore backup** now accepts that file.
- On the next sync, it merges with what's in Drive now, so nothing current is lost. Today's lists also wait in **Before sync**.

## Under the hood
- **New files:**
  - `src/storage/syncplan.js`: the plan, the answers, Merge and Compare. These are plain functions.
  - `src/storage/syncui.js`: the two windows.
  - `src/storage/snapshots.js`: the copies, in their own database.
  - `src/storage/device.js`: the device name.
  - `src/styles/sync.css`: the look of the windows.
- **Each list now records when, and on which device, it last changed** (`changedAt`, `changedOn`). This is worked out on every save in `landingData.js`, so no other code has to remember to do it.
- **Changed:**
  - `drive.js` (the sync step);
  - `backup.js` (a restore makes a copy first, merges instead of replacing, and accepts Drive's own data file);
  - `main.js` and `app/index.html` (the ⚙ item);
  - `es.js` (46 Spanish phrases).

## Tests
- New: `tests/sync.spec.js` (6 tests):
  - different lists on two devices, after a restored backup: both kept;
  - the same name: Compare, then Merge, with the chart moving over and Before sync's Bring back;
  - Not now, asking again, and Keep both;
  - a list changed on both sides versus on one side;
  - Spanish with your own words;
  - restoring an older "ClassMap data.json", with today's lists waiting in Before sync.
- Updated: `share.spec.js`, since the ⚙ menu has one more item.
