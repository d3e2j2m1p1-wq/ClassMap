// ═══════════════════════════════════════════════
//  ClassMap Slides: ready-made templates (Slides 16). Each one is a small deck made here in code,
//  in ClassMap's own words and designs (nothing copied). Text in {{double braces}} is for
//  "One slide per row" (certificates, name tags…): fill it from a spreadsheet, one copy per row.
//  pickTemplate() shows them with a picture of their first slide; your brand kit can dress them.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, $$, el, esc, openDialog } from './ui.js';
import { newDeck, fixDeck, uid, textBlock } from './model.js';
import { docFromLines } from './pptx.js';
import { thumb, ensureFonts } from './render.js';
import { targetOf } from './sizes.js';
import { defaultKit, applyKit } from './brandkits.js';

// ['h1', 'words'] … → a text block (li: bullets, ol: numbered)
const lines = ls => docFromLines(ls.map(([k, s, a]) => ({ kind: k === 'ol' ? 'li' : k, ordered: k === 'ol', level: 0, align: a || null, content: s ? [{ type: 'text', text: s }] : [] })));
const text = (ls, more = {}) => ({ ...textBlock(lines(ls)), ...more });
const at = (x, y, w, r = 0) => ({ box: { x, y, w, r } });
const shape = (kind, fill, x, y, w, more = {}) => ({ id: uid(), type: 'shape', shape: kind, size: 's', box: { x, y, w, r: 0 },
  ...(kind === 'line' ? { fill: null, line: fill, lw: 3, ar: 40, flat: 'h' } : { fill, line: null, lw: 2, ar: 1 }), ...more });
const slide = (blocks, more = {}) => ({ id: uid(), notes: '', blocks, ...more });
const free = (blocks, more = {}) => slide(blocks, { free: true, ...more });
const slot = (b, s) => ({ ...b, slot: s });

// Slides 17: board pieces
const note = (color, x, y, words, w = 260) => ({ id: uid(), type: 'sticky', color, doc: lines([['p', words]]), box: { x, y, w, r: 0 } });
const head = (words, x, y, w, more = {}) => text([['h2', words, 'center']], { ...at(x, y, w), ...more });
export const TEMPLATES = [
  { id: 'lesson', group: 'Lessons', name: 'Lesson', sub: 'Goals, warm-up, new words, practice, exit ticket', theme: 'paper', slides: () => [
    slide([text([['h1', 'Today’s lesson'], ['p', 'Subject · Date']])], { layout: 'title' }),
    slide([slot(text([['h2', 'Today we will']]), 'title'), slot(text([['li', 'Learn …'], ['li', 'Practise …'], ['li', 'Show what we know by …']]), 'body')], { layout: 'agenda' }),
    slide([text([['h2', 'Warm-up'], ['p', 'Think, then talk with a partner:'], ['p', 'What do you already know about …?']])]),
    slide([slot(text([['h2', 'New words']]), 'title'), slot(text([['h3', 'Word'], ['p', 'What it means, in simple words.']]), 'a'), slot(text([['h3', 'Word'], ['p', 'What it means, in simple words.']]), 'b')], { layout: 'two' }),
    slide([slot(text([['h2', 'Practice']]), 'title'), slot(text([['ol', 'Read the problem.'], ['ol', 'Try it on your own.'], ['ol', 'Check with a partner.']]), 'body')], { layout: 'steps' }),
    slide([text([['h2', 'Exit ticket'], ['ol', 'One thing I learned:'], ['ol', 'One question I still have:'], ['ol', 'How sure do I feel? 1 2 3 4 5']])], { notes: 'Collect these at the door.' }),
  ] },
  { id: 'vocab', group: 'Lessons', name: 'Vocabulary', sub: 'A word on each slide: meaning and a sentence', theme: 'easy', slides: () => [
    slide([text([['h1', 'Words of the week']])], { layout: 'title' }),
    ...['{{word}}', 'Word two', 'Word three'].map(w => slide([slot(text([['h2', w]]), 'title'), slot(text([['h3', 'Meaning'], ['p', 'What it means.']]), 'a'), slot(text([['h3', 'In a sentence'], ['p', 'Use it in a sentence.']]), 'b')], { layout: 'comparison' })),
  ] },
  { id: 'lab', group: 'Lessons', name: 'Science lab', sub: 'Question, guess, materials, steps, results', theme: 'calm', slides: () => [
    slide([text([['h1', 'Lab: …'], ['p', 'Our question: …']])], { layout: 'title' }),
    slide([text([['h2', 'What we think will happen'], ['p', 'I think … because …']])]),
    slide([slot(text([['h2', 'Materials']]), 'title'), slot(text([['li', ''], ['li', ''], ['li', '']]), 'a'), slot(text([['h3', 'Safety'], ['li', 'Goggles on'], ['li', 'Hands washed']]), 'b')], { layout: 'two' }),
    slide([slot(text([['h2', 'Steps']]), 'title'), slot(text([['ol', 'First, …'], ['ol', 'Next, …'], ['ol', 'Then, …'], ['ol', 'Last, …']]), 'body')], { layout: 'steps' }),
    slide([text([['h2', 'Results'], ['p', 'What we saw:']])]),
    slide([text([['h2', 'What we learned'], ['p', 'Was our guess right? How do we know?']])]),
  ] },
  { id: 'agenda', group: 'Classroom', name: 'Weekly agenda', sub: 'The week at a glance', theme: 'notebook', slides: () => [
    slide([slot(text([['h2', 'This week']]), 'title'), slot(text([['li', 'Monday: …'], ['li', 'Tuesday: …'], ['li', 'Wednesday: …'], ['li', 'Thursday: …'], ['li', 'Friday: …']]), 'body')], { layout: 'agenda' }),
  ] },
  { id: 'rules', group: 'Classroom', name: 'Class rules poster', sub: 'Letter size, to print', size: 'letter', theme: 'sunny', slides: () => [
    free([
      shape('roundRect', 'accent', 60, 60, 780, { ar: 4.2 }),
      text([['h1', 'Our class rules', 'center']], { ...at(100, 100, 700), style: { font: 'Bebas Neue', size: 1.6 } }),
      ...['Be kind.', 'Listen when others speak.', 'Try your best.', 'Ask for help.', 'Take care of our room.'].map((r, i) => [
        shape('ellipse', ['teal', 'coral', 'amber', 'green', 'teal'][i], 90, 300 + i * 150, 110),
        text([['h2', String(i + 1), 'center']], { ...at(90, 318 + i * 150, 110) }),
        text([['h2', r]], { ...at(240, 320 + i * 150, 600) }),
      ]).flat(),
    ]),
  ] },
  { id: 'school-night', group: 'Families', name: 'Back-to-school night', sub: 'Welcome families to your class', theme: 'coral', slides: () => [
    slide([text([['h1', 'Welcome to Room …'], ['p', 'Back-to-school night']])], { layout: 'title' }),
    slide([text([['h2', 'About me'], ['p', 'Where I’m from, what I love about teaching, and something fun.']])], { layout: 'image-right' }),
    slide([slot(text([['h2', 'A day in our class']]), 'title'), slot(text([['li', '8:00  Morning meeting'], ['li', '8:30  Reading'], ['li', '10:00  Math'], ['li', '12:00  Lunch'], ['li', '1:00  Science']]), 'body')], { layout: 'timeline' }),
    slide([slot(text([['h2', 'How we work together']]), 'title'), slot(text([['h3', 'At school'], ['li', '…']]), 'a'), slot(text([['h3', 'At home'], ['li', '…']]), 'b')], { layout: 'two' }),
    slide([text([['h2', 'How to reach me'], ['p', 'Email: …'], ['p', 'Best time to call: …']])]),
  ] },
  { id: 'newsletter', group: 'Families', name: 'Class newsletter', sub: 'A page to print or send home', format: 'page', theme: 'newspaper', slides: () => [
    slide([text([['h1', 'Room … News'], ['p', 'Month, year'], ['h2', 'What we’re learning'], ['p', 'This month we …'], ['h2', 'Dates to remember'], ['li', '…'], ['li', '…'], ['h2', 'How you can help at home'], ['p', '…'], ['h2', 'Shout-outs'], ['p', '…']])]),
  ] },
  { id: 'trip', group: 'Families', name: 'Field trip flyer', sub: 'Letter size, with a permission slip', size: 'letter', theme: 'ocean', slides: () => [
    free([
      text([['h1', 'Field trip!', 'center'], ['p', 'Where we’re going', 'center']], { ...at(80, 70, 740), style: { font: 'Lobster', size: 1.4 } }),
      shape('roundRect', 'teal', 80, 330, 360, { ar: 1.4 }), text([['h3', 'When', 'center'], ['p', 'Day, date', 'center'], ['p', 'Leave … · Back …', 'center']], { ...at(100, 380, 320) }),
      shape('roundRect', 'coral', 460, 330, 360, { ar: 1.4 }), text([['h3', 'Bring', 'center'], ['p', 'Lunch, water, a jacket', 'center']], { ...at(480, 380, 320) }),
      shape('line', 'ink', 80, 700, 740, { dash: 'dashed' }),
      text([['h3', 'Permission slip'], ['p', 'My child, ________________________, may go on the trip.'], ['p', 'Signed: ________________________   Date: __________']], { ...at(80, 740, 740) }),
    ]),
  ] },
  { id: 'certificate', group: 'Celebrations', name: 'Certificate', sub: 'Letter, landscape. One per student with a spreadsheet', size: 'certificate', theme: 'moody', slides: () => [
    free([
      shape('frame', 'accent', 30, 30, 1104, { ar: 1104 / 840 }),
      text([['h3', 'Certificate of achievement', 'center']], { ...at(150, 150, 864), style: { font: 'DM Serif Display', size: 1.2 } }),
      text([['p', 'This certificate goes to', 'center']], { ...at(150, 270, 864) }),
      text([['h1', '{{name}}', 'center']], { ...at(150, 330, 864), style: { font: 'Pacifico', size: 1.7 } }),
      text([['p', 'for {{reason}}', 'center']], { ...at(150, 500, 864) }),
      shape('line', 'ink', 200, 700, 300), shape('line', 'ink', 664, 700, 300),
      text([['p', 'Date', 'center']], { ...at(200, 712, 300) }), text([['p', 'Teacher', 'center']], { ...at(664, 712, 300) }),
    ]),
  ] },
  { id: 'nametag', group: 'Celebrations', name: 'Name tags', sub: '4 × 3 in. One per student with a spreadsheet', size: 'nametag', theme: 'coral', slides: () => [
    free([
      shape('rect', 'accent', 0, 0, 1200, { ar: 1200 / 230 }),
      text([['h3', 'Hello, my name is', 'center']], { ...at(60, 70, 1080), style: { size: 1.5 } }),
      text([['h1', '{{name}}', 'center']], { ...at(60, 380, 1080), style: { font: 'Permanent Marker', size: 2.2 } }),
    ]),
  ] },
  { id: 'star', group: 'Celebrations', name: 'Student of the week', sub: 'A square post or a screen', format: 'square', theme: 'bold', slides: () => [
    free([
      shape('star5', 'amber', 340, 80, 400),
      text([['h3', 'Student of the week', 'center']], { ...at(90, 520, 900), style: { size: 1.3 } }),
      text([['h1', '{{name}}', 'center']], { ...at(90, 620, 900), style: { font: 'Baloo 2', size: 1.8 } }),
      text([['p', '{{why}}', 'center']], { ...at(140, 830, 800) }),
    ]),
  ] },
  { id: 'bookmark', group: 'Celebrations', name: 'Reading bookmark', sub: '2 × 6 in, to print and cut', size: 'bookmark', theme: 'calm', slides: () => [
    free([
      text([['h1', 'Keep reading!', 'center']], { ...at(60, 200, 780), style: { font: 'Lobster', size: 1.8 } }),
      shape('heart', 'coral', 300, 650, 300),
      text([['p', 'This book belongs to', 'center'], ['h2', '{{name}}', 'center']], { ...at(60, 1150, 780) }),
      text([['h3', 'Pages I read'], ['p', 'Mon ____'], ['p', 'Tue ____'], ['p', 'Wed ____'], ['p', 'Thu ____'], ['p', 'Fri ____']], { ...at(160, 1650, 600), style: { size: 1.3 } }),
    ]),
  ] },
  { id: 'event', group: 'Screens and social', name: 'Event post', sub: 'A square post for a school event', format: 'square', theme: 'night', slides: () => [
    free([
      shape('burst', 'coral', 700, 60, 320),
      text([['h1', 'Science fair'], ['p', 'Friday · 6 pm · the gym']], { ...at(90, 380, 900), style: { font: 'Bebas Neue', size: 2 } }),
      text([['p', 'Everyone welcome!']], { ...at(90, 820, 900) }),
    ]),
  ] },
  { id: 'brainstorm', group: 'Boards', name: 'Brainstorm', sub: 'A big idea in the middle, notes all around', format: 'board', theme: 'paper', slides: () => [
    free([
      text([['h1', 'Brainstorm']], at(80, 60, 1400)),
      shape('ellipse', 'accent', 1030, 520, 500, { ar: 1.25 }),
      text([['h2', 'Our big question', 'center']], at(1060, 640, 440)),
      note('yellow', 560, 300, 'An idea'), note('pink', 1700, 280, 'Another idea'), note('blue', 520, 900, 'A question'), note('green', 1760, 920, 'Something we know'),
    ]),
  ] },
  { id: 'kwl', group: 'Boards', name: 'KWL chart', sub: 'What we Know, Want to know, and Learned', format: 'board', theme: 'calm', slides: () => [
    free([
      text([['h1', 'KWL chart: …']], at(80, 50, 1400)),
      ...[['Know', 'teal', 'yellow'], ['Want to know', 'coral', 'pink'], ['Learned', 'green', 'green']].flatMap(([h, c, n], i) => [
        shape('roundRect', c, 80 + i * 810, 200, 780, { ar: 780 / 1160, style: { op: 0.18 } }),
        head(h, 100 + i * 810, 230, 740),
        note(n, 140 + i * 810, 380, 'Add a note'),
      ]),
    ]),
  ] },
  { id: 'venn', group: 'Boards', name: 'Venn diagram', sub: 'Two circles: different, and the same', format: 'board', theme: 'ocean', slides: () => [
    free([
      text([['h1', 'Compare: … and …', 'center']], at(80, 50, 2400)),
      shape('ellipse', 'teal', 380, 220, 1100, { style: { op: 0.25 } }),
      shape('ellipse', 'coral', 1080, 220, 1100, { style: { op: 0.25 } }),
      head('Only …', 500, 300, 460), head('Both', 1050, 300, 460), head('Only …', 1600, 300, 460),
      note('blue', 600, 600, 'A difference'), note('yellow', 1150, 600, 'Something they share'), note('pink', 1700, 600, 'A difference'),
    ]),
  ] },
  { id: 'tchart', group: 'Boards', name: 'T-chart', sub: 'Two sides: for and against, before and after…', format: 'board', theme: 'notebook', slides: () => [
    free([
      text([['h1', 'T-chart: …', 'center']], at(80, 50, 2400)),
      head('One side', 200, 230, 1000), head('The other side', 1360, 230, 1000),
      shape('line', 'ink', 160, 360, 2240), shape('line', 'ink', 1270, 900, 1060, { box: { x: 750, y: 880, w: 1060, r: 90 } }),
      note('green', 300, 450, 'A reason'), note('orange', 1500, 450, 'A reason'),
    ]),
  ] },
  { id: 'parking', group: 'Boards', name: 'Question parking lot', sub: 'A place for questions during a lesson', format: 'board', theme: 'sunny', slides: () => [
    free([
      text([['h1', 'Question parking lot'], ['p', 'Park a question here. We’ll answer them before the end of class.']], at(80, 60, 2000)),
      ...[0, 1, 2, 3].map(i => shape('rect', 'ink', 120 + i * 600, 340, 540, { ar: 540 / 900, line: 'ink', lw: 4, fill: null, style: { bd: { c: 'ink', w: 6, d: 'dashed' } } })),
      note('yellow', 260, 480, 'My question…'),
    ]),
  ] },
];

// A template → a new deck (not saved yet). kit: a brand kit to dress it.
export function deckFromTemplate(tpl, { kit = null, title = '' } = {}) {
  const target = tpl.size ? targetOf(tpl.size) : null;
  const d = newDeck({ title: title || t(tpl.name), ...(target ? target : { format: tpl.format || 'slides16' }) });
  d.theme = tpl.theme || 'paper';
  d.slides = tpl.slides().map(s => ({ ...s, notes: s.notes ? t(s.notes) : '' }));
  // the template's own words, in the teacher's language
  const words = x => /[A-Za-z]/.test(x.replace(/\{\{\w+\}\}/g, ''));   // leave numbers, lines and lone {{fields}} as they are
  const tr = node => { if (node.type === 'text' && node.text && words(node.text)) node.text = t(node.text); (node.content || []).forEach(tr); };
  d.slides.forEach(s => s.blocks.forEach(b => { if (b.doc) tr(b.doc); }));
  if (kit) applyKit(d, kit);
  return fixDeck(d);
}

// The window: every template with a picture of its first slide
export async function pickTemplate() {
  const kit = defaultKit();
  const body = el('div', { class: 'sl-tpl' });
  const groups = [...new Set(TEMPLATES.map(x => x.group))];
  body.innerHTML = `${kit ? `<label class="sl-check sl-tpl-kit"><input type="checkbox" class="tpl-kit" checked> ${esc(t('Use my brand kit: {}', kit.name))}</label>` : ''}
    ${groups.map(g => `<h4>${esc(t(g))}</h4><div class="sl-tpl-grid">${TEMPLATES.filter(x => x.group === g).map(x => `<button type="button" class="sl-tpl-card" data-tpl="${x.id}"><span class="sl-tpl-pic"></span><b>${esc(t(x.name))}</b><small>${esc(t(x.sub))}</small></button>`).join('')}</div>`).join('')}`;
  let picked = null;
  const draw = async () => {
    const useKit = kit && $('.tpl-kit', body)?.checked;
    for (const card of $$('.sl-tpl-card', body)) {
      const tpl = TEMPLATES.find(x => x.id === card.dataset.tpl);
      const d = deckFromTemplate(tpl, { kit: useKit ? kit : null });
      await ensureFonts(d);
      const pic = $('.sl-tpl-pic', card);
      pic.innerHTML = '';
      pic.append(thumb(d, d.slides[0], 200, 130));
    }
  };
  body.addEventListener('change', e => { if (e.target.classList.contains('tpl-kit')) draw(); });
  body.addEventListener('click', e => {
    const c = e.target.closest('[data-tpl]');
    if (!c) return;
    picked = TEMPLATES.find(x => x.id === c.dataset.tpl);
    $('.sl-dialog-x', body.closest('.sl-overlay'))?.click();
  });
  let useKit = !!kit;
  body.addEventListener('change', e => { if (e.target.classList.contains('tpl-kit')) useKit = e.target.checked; });
  await openDialog({ title: t('Templates'), body, className: 'sl-wide-dialog sl-tpl-dialog', actions: [{ label: t('Cancel'), value: null }], onOpen: () => { draw(); } });
  return picked ? deckFromTemplate(picked, { kit: useKit ? kit : null }) : null;
}
