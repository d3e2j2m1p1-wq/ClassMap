// ═══════════════════════════════════════════════
//  The ClassMap illustration library: hand-drawn pictures in the ClassMap style, served with
//  the site (so they work offline once seen). A picture whose file isn't there yet is simply
//  not shown, so new ones appear as soon as their files are added to public/art/library/.
//  Inserting one copies it into the deck, like any picture.
// ═══════════════════════════════════════════════
export const LIBRARY = [
  // from the homepage
  ['apple.webp', 'Apple', 'school food fruit'], ['calendar.webp', 'Calendar', 'date month schedule'], ['clock.webp', 'Alarm clock', 'time morning'],
  ['pencil.webp', 'Pencil', 'write school'], ['seating.webp', 'Seating chart', 'class clipboard'], ['star.webp', 'Star', 'great job reward'],
  ['sticky.webp', 'Sticky note', 'note reminder'], ['teacher-hd.webp', 'Teacher walking', 'teacher person'], ['teacher-table.webp', 'Teacher at a desk', 'teacher person'],
  ['teacher-wave.webp', 'Teacher waving', 'teacher hello person'], ['wren.webp', 'Wren', 'bird animal'], ['wren-card.webp', 'Wren with a note', 'bird message'],
  ['wren-fly.webp', 'Wren flying', 'bird'], ['wren-nap.webp', 'Wren napping', 'bird rest quiet'], ['scene-school.webp', 'Schoolhouse', 'school building'],
  ['scene-bridge.webp', 'Bridge', 'place'], ['scene-sakura.webp', 'Cherry tree', 'tree spring nature'], ['branch.webp', 'Blossom branch', 'spring nature flower'],
  ['sprig.webp', 'Blossoms', 'flower spring'], ['plane-side.webp', 'Paper plane', 'send fly'],
  // new pieces (prompts in ILLUSTRATION-PROMPTS.md); each shows once its file is in public/art/library/
  ['library/books.webp', 'Stack of books', 'reading library'], ['library/backpack.webp', 'Backpack', 'school bag'],
  ['library/globe.webp', 'Globe', 'geography world map'], ['library/microscope.webp', 'Microscope', 'science lab'],
  ['library/beaker.webp', 'Beaker', 'science chemistry experiment'], ['library/lightbulb.webp', 'Light bulb', 'idea think'],
  ['library/magnifier.webp', 'Magnifying glass', 'look closely investigate'], ['library/ruler-protractor.webp', 'Ruler and protractor', 'math measure geometry'],
  ['library/calculator.webp', 'Calculator', 'math numbers'], ['library/paint-palette.webp', 'Paint palette', 'art color'],
  ['library/music-notes.webp', 'Music notes', 'music sing'], ['library/soccer-ball.webp', 'Soccer ball', 'sport PE play'],
  ['library/plant-pot.webp', 'Seedling in a pot', 'plant grow science'], ['library/sun-cloud.webp', 'Sun and cloud', 'weather'],
  ['library/earth-moon.webp', 'Earth and moon', 'space planet'], ['library/trophy.webp', 'Trophy', 'win award'],
  ['library/speech-bubbles.webp', 'Speech bubbles', 'talk discuss'], ['library/hand-raised.webp', 'Raised hand', 'question participate'],
  ['library/students-group.webp', 'Students working together', 'group team people'], ['library/laptop.webp', 'Laptop', 'computer technology'],
];
export const LIBRARY_BASE = '/art/';
