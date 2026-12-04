// ═══════════════════════════════════════════════
//  ClassMap Slides: one slide per row (Slides 16). Put {{fields}} in a slide (a certificate with
//  {{name}}, a name tag, a flashcard with {{word}} and {{meaning}}), open or paste a spreadsheet, and
//  each row becomes its own copy of the slide. Everything stays on this device.
//    Spreadsheets: CSV or tab-separated text, pasted or opened, and Excel (.xlsx, first sheet).
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, $$, el, esc, openDialog, pickFile } from './ui.js';
import { cloneSlide } from './model.js';

const FIELD = /\{\{\s*([\p{L}\p{N}_ ]{1,30}?)\s*\}\}/gu;
export const MAX_ROWS = 300;
const norm = s => String(s).trim().toLowerCase().replace(/[\s_]+/g, ' ');

// Every bit of text in a slide that can hold a {{field}}: [get, set] pairs
function texts(slide) {
  const out = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'text' && typeof node.text === 'string') out.push([() => node.text, v => { node.text = v; }]);
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  for (const b of slide.blocks) {
    for (const k of ['doc', 'title', 'body']) if (b[k] && typeof b[k] === 'object') walk(b[k]);
    for (const k of ['alt', 'label', 'title', 'text', 'name']) if (typeof b[k] === 'string') out.push([() => b[k], v => { b[k] = v; }]);
    if (Array.isArray(b.tabs)) b.tabs.forEach(tab => { if (typeof tab.title === 'string') out.push([() => tab.title, v => { tab.title = v; }]); if (tab.doc) walk(tab.doc); });
    if (Array.isArray(b.cards)) b.cards.forEach(c => ['front', 'back'].forEach(k => { if (typeof c[k] === 'string') out.push([() => c[k], v => { c[k] = v; }]); }));
  }
  out.push([() => slide.notes || '', v => { slide.notes = v; }]);
  return out;
}
export function fieldsIn(slide) {
  const seen = new Map();
  for (const [get] of texts(slide)) for (const m of get().matchAll(FIELD)) if (!seen.has(norm(m[1]))) seen.set(norm(m[1]), m[1].trim());
  return [...seen.values()];
}
// A copy of the slide with one row's values (map: field → column number)
export function fillSlide(slide, row, map) {
  const s = cloneSlide(slide);
  for (const [get, set] of texts(s)) {
    const v = get();
    if (v.includes('{{')) set(v.replace(FIELD, (all, f) => { const c = map[norm(f)]; return c == null || c < 0 ? all : String(row[c] ?? ''); }));
  }
  return s;
}

// ── Reading a spreadsheet ──
// CSV or tab-separated (quotes, "" inside quotes, line breaks inside quotes)
export function parseTable(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const sep = (first.match(/\t/g) || []).length >= (first.match(/[,;]/g) || []).length && first.includes('\t') ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"' && cell === '') { q = true; continue; }
    if (ch === sep) { row.push(cell); cell = ''; continue; }
    if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; continue; }
    cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c));
}
// The first sheet of an Excel file (.xlsx)
export async function readXlsx(blob) {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(blob);
  const xml = async p => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
  const shared = [...((await xml('xl/sharedStrings.xml'))?.getElementsByTagName('si') || [])].map(si => [...si.getElementsByTagName('t')].map(x => x.textContent).join(''));
  // the first sheet, as the workbook lists them
  let path = 'xl/worksheets/sheet1.xml';
  const wb = await xml('xl/workbook.xml'), rels = await xml('xl/_rels/workbook.xml.rels');
  const first = wb?.getElementsByTagName('sheet')[0];
  const rid = first?.getAttribute('r:id') || first?.getAttributeNS?.('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  const rel = rid && [...(rels?.getElementsByTagName('Relationship') || [])].find(r => r.getAttribute('Id') === rid);
  if (rel) { const tg = rel.getAttribute('Target'); path = tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg.replace(/^\.\//, ''); }
  const sheet = await xml(path);
  if (!sheet) return [];
  const col = ref => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const rows = [];
  for (const r of sheet.getElementsByTagName('row')) {
    const out = [];
    for (const c of r.getElementsByTagName('c')) {
      const type = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      const val = type === 's' ? shared[+v] ?? '' : type === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
      out[c.getAttribute('r') ? col(c.getAttribute('r')) : out.length] = String(val).trim();
    }
    rows.push(Array.from(out, x => x ?? ''));
  }
  return rows.filter(r => r.some(c => c));
}
export async function readSheetFile(file) {
  if (/\.xlsx$/i.test(file.name) || file.type.includes('spreadsheetml')) return readXlsx(file);
  return parseTable(await file.text());
}

// ── The window ──
// Resolves to { slides, where: 'after' | 'new', keep } or null
export async function mergeDialog(slide) {
  const fields = fieldsIn(slide);
  let rows = null, map = {};
  const body = el('div', { class: 'sl-merge' });
  body.innerHTML = `<p>${esc(t('Each row of a spreadsheet becomes its own copy of this slide. Put {{fields}} in the slide where the words should change, like {{name}}.'))}</p>
    <p class="sl-merge-fields">${fields.length ? `${esc(t('In this slide:'))} ${fields.map(f => `<code>{{${esc(f)}}}</code>`).join(' ')}` : `<b>${esc(t('This slide has no {{fields}} yet. Type one into its text, like {{name}}, then come back.'))}</b>`}</p>
    <div class="sl-merge-src"><button type="button" class="sl-btn sl-btn-ghost" data-m="open">${esc(t('Open a spreadsheet (Excel or CSV)'))}</button>
      <label class="sl-field"><span>${esc(t('Or paste rows from a spreadsheet'))}</span><textarea class="mg-paste" rows="4" placeholder="${esc(t('name\treason\nAna\tkindness\nLeo\treading 20 books'))}"></textarea></label></div>
    <div class="sl-merge-map" hidden></div>
    <div class="sl-merge-where" hidden>
      <label class="sl-check"><input type="radio" name="mg-where" value="after" checked> ${esc(t('Add them after this slide'))}</label>
      <label class="sl-check"><input type="radio" name="mg-where" value="new"> ${esc(t('Put them in a new deck'))}</label>
      <label class="sl-check"><input type="checkbox" class="mg-keep"> ${esc(t('Keep this slide too (with its {{fields}})'))}</label>
    </div>
    <p class="sl-merge-err" role="alert" hidden></p>`;
  const err = m => { const e = $('.sl-merge-err', body); e.hidden = !m; e.textContent = m || ''; };
  const paintMap = () => {
    const box = $('.sl-merge-map', body), where = $('.sl-merge-where', body);
    if (!rows || rows.length < 2) { box.hidden = where.hidden = true; return; }
    const head = rows[0], data = rows.slice(1, MAX_ROWS + 1);
    for (const f of fields) if (map[norm(f)] == null) { const i = head.findIndex(h => norm(h) === norm(f)); map[norm(f)] = i; }
    box.hidden = where.hidden = false;
    box.innerHTML = `${fields.map(f => `<label class="sl-field sl-merge-f"><span><code>{{${esc(f)}}}</code></span><select data-f="${esc(norm(f))}"><option value="-1">${esc(t('(leave it as it is)'))}</option>${head.map((h, i) => `<option value="${i}" ${map[norm(f)] === i ? 'selected' : ''}>${esc(h || t('Column {}', i + 1))}</option>`).join('')}</select></label>`).join('')}
      <p class="sl-merge-count"><b>${esc(tn(data.length, '{} slide will be made', '{} slides will be made'))}</b>${rows.length - 1 > MAX_ROWS ? ` · ${esc(t('only the first {} rows', MAX_ROWS))}` : ''}</p>
      <div class="sl-merge-preview"><table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${data.slice(0, 4).map(r => `<tr>${head.map((_, i) => `<td>${esc(r[i] || '')}</td>`).join('')}</tr>`).join('')}</table></div>`;
  };
  const take = r => { rows = r; map = {}; err(rows.length < 2 ? t('That needs a header row and at least one more row.') : ''); paintMap(); };
  body.addEventListener('click', async e => {
    if (!e.target.closest('[data-m="open"]')) return;
    const [f] = await pickFile({ accept: '.csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    if (!f) return;
    try { take(await readSheetFile(f)); } catch { err(t("That file couldn't be read. Save it as .xlsx or .csv and try again.")); }
  });
  body.addEventListener('input', e => { if (e.target.classList.contains('mg-paste')) take(parseTable(e.target.value)); });
  body.addEventListener('change', e => { const f = e.target.dataset.f; if (f != null) map[f] = +e.target.value; });
  let out = null;
  await openDialog({ title: t('One slide per row'), body, className: 'sl-wide-dialog sl-merge-dialog', actions: [{ label: t('Cancel'), value: null }, { label: t('Make the slides'), kind: 'primary', onClick: () => {
    if (!fields.length) { err(t('This slide has no {{fields}} yet. Type one into its text, like {{name}}, then come back.')); return false; }
    if (!rows || rows.length < 2) { err(t('Open or paste a spreadsheet first.')); return false; }
    if (!Object.values(map).some(c => c >= 0)) { err(t('Choose a column for at least one field.')); return false; }
    const data = rows.slice(1, MAX_ROWS + 1);
    out = { slides: data.map(r => fillSlide(slide, r, map)), where: $('[name="mg-where"]:checked', body).value, keep: $('.mg-keep', body).checked };
  } }] });
  void $$;
  return out;
}
