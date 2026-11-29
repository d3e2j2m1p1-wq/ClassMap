// ═══════════════════════════════════════════════
//  ClassMap Slides: open a PowerPoint file (.pptx), read entirely in the browser.
//  Phase 1 brings in each slide's text (titles, text, bulleted and numbered lists with their
//  levels, table text), its pictures and speaker notes, in slide order, placed into ClassMap's
//  layout. Charts, SmartArt, video and some picture types come later; the report says what was
//  left out. Nothing is uploaded.
// ═══════════════════════════════════════════════
import JSZip from 'jszip';
import { newDeck, textBlock, imageBlock, uid } from './model.js';
import { docFromBlocks } from './pm.js';
import { putAsset } from './store.js';

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };
const kids = (n, name) => [...(n?.children || [])].filter(c => c.nodeName === name);
const kid = (n, name) => kids(n, name)[0] || null;
const all = (n, name) => (n ? [...n.getElementsByTagName(name)] : []);
const parse = s => new DOMParser().parseFromString(s, 'application/xml');
const dirOf = p => p.slice(0, p.lastIndexOf('/') + 1);
function resolvePath(base, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (dirOf(base) + target).split('/');
  const out = [];
  for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }
  return out.join('/');
}
async function readXML(zip, path) {
  const f = zip.file(path);
  return f ? parse(await f.async('string')) : null;
}
async function relsOf(zip, path) {
  const doc = await readXML(zip, dirOf(path) + '_rels/' + path.slice(path.lastIndexOf('/') + 1) + '.rels');
  const map = new Map();
  for (const r of all(doc, 'Relationship')) map.set(r.getAttribute('Id'), { target: resolvePath(path, r.getAttribute('Target') || ''), type: r.getAttribute('Type') || '', external: r.getAttribute('TargetMode') === 'External' });
  return map;
}

// One paragraph's text (runs, fields and line breaks)
function paraText(p) {
  let s = '';
  for (const n of p.children) {
    if (n.nodeName === 'a:r' || n.nodeName === 'a:fld') s += all(n, 'a:t').map(x => x.textContent).join('');
    else if (n.nodeName === 'a:br') s += ' ';
  }
  return s.replace(/\s+/g, ' ').trim();
}

export async function importPptx(file) {
  const report = { slides: 0, charts: 0, diagrams: 0, media: 0, pictures: 0 };
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new Error('not-pptx'); }
  const pres = await readXML(zip, 'ppt/presentation.xml');
  if (!pres) throw new Error('not-pptx');
  const presRels = await relsOf(zip, 'ppt/presentation.xml');
  const sz = all(pres, 'p:sldSz')[0];
  const ratio = sz ? Number(sz.getAttribute('cx')) / Number(sz.getAttribute('cy')) : 16 / 9;
  const core = await readXML(zip, 'docProps/core.xml');
  const title = (all(core, 'dc:title')[0]?.textContent || '').trim() || file.name.replace(/\.pptx$/i, '');
  const deck = newDeck({ title, format: Math.abs(ratio - 4 / 3) < 0.05 ? 'slides4' : 'slides16' });
  deck.slides = [];

  const ids = all(pres, 'p:sldId').map(n => n.getAttribute('r:id'));
  const assetCache = new Map();
  for (const rid of ids) {
    const rel = presRels.get(rid);
    if (!rel) continue;
    const xml = await readXML(zip, rel.target);
    if (!xml) continue;
    const rels = await relsOf(zip, rel.target);
    const items = [];       // { y, x, order, kind: 'text', lines } | { kind: 'image', asset, alt }
    let order = 0;
    const walk = async tree => {
      for (const n of tree.children) {
        const name = n.nodeName;
        if (name === 'p:grpSp') { await walk(n); continue; }
        const off = all(n, 'a:off')[0];
        const y = off ? Number(off.getAttribute('y')) : null, x = off ? Number(off.getAttribute('x')) : 0;
        if (name === 'p:sp') {
          const ph = all(kid(n, 'p:nvSpPr'), 'p:ph')[0];
          const phType = ph ? (ph.getAttribute('type') || 'body') : '';
          if (['dt', 'ftr', 'sldNum', 'hdr'].includes(phType)) continue;
          const body = kid(n, 'p:txBody');
          if (!body) continue;
          const isTitle = phType === 'title' || phType === 'ctrTitle';
          const bulletsByDefault = phType === 'body' || phType === 'obj' || (ph && !phType);
          const lines = [];
          for (const p of kids(body, 'a:p')) {
            const text = paraText(p);
            if (!text) continue;
            const pPr = kid(p, 'a:pPr');
            const level = Number(pPr?.getAttribute('lvl') || 0);
            if (isTitle) { lines.push({ kind: phType === 'ctrTitle' ? 'h1' : 'h2', text }); continue; }
            if (phType === 'subTitle') { lines.push({ kind: 'p', text }); continue; }
            const none = pPr && kid(pPr, 'a:buNone');
            const auto = pPr && kid(pPr, 'a:buAutoNum');
            const char = pPr && kid(pPr, 'a:buChar');
            if (!none && (auto || char || bulletsByDefault)) lines.push({ kind: 'li', level, ordered: !!auto, text });
            else lines.push({ kind: 'p', text });
          }
          if (lines.length) items.push({ kind: 'text', y: isTitle ? -2 : phType === 'subTitle' ? -1 : y, x, order: order++, lines });
        } else if (name === 'p:pic') {
          const blip = all(n, 'a:blip')[0];
          const r = rels.get(blip?.getAttribute('r:embed'));
          const ext = (r?.target.split('.').pop() || '').toLowerCase();
          if (!r || !MIME[ext] || !zip.file(r.target)) { report.media++; continue; }
          let asset = assetCache.get(r.target);
          if (!asset) {
            const bytes = await zip.file(r.target).async('uint8array');
            asset = await putAsset(new Blob([bytes], { type: MIME[ext] }));
            assetCache.set(r.target, asset);
          }
          const alt = all(n, 'p:cNvPr')[0]?.getAttribute('descr') || '';
          if (all(n, 'a:videoFile').length || all(n, 'p14:media').length) report.media++;
          items.push({ kind: 'image', y, x, order: order++, asset, alt });
          report.pictures++;
        } else if (name === 'p:graphicFrame') {
          const tbl = all(n, 'a:tbl')[0];
          if (tbl) {
            const lines = all(tbl, 'a:tr').map(tr => ({ kind: 'p', text: all(tr, 'a:tc').map(tc => all(tc, 'a:p').map(paraText).filter(Boolean).join(' ')).join('  |  ') })).filter(l => l.text.replace(/[|\s]/g, ''));
            if (lines.length) items.push({ kind: 'text', y, x, order: order++, lines });
          } else if (all(n, 'c:chart').length) report.charts++;
          else if (all(n, 'dgm:relIds').length) report.diagrams++;
          else report.media++;
        }
      }
    };
    const tree = all(xml, 'p:spTree')[0];
    if (tree) await walk(tree);
    items.sort((a, b) => ((a.y ?? 1e12) - (b.y ?? 1e12)) || (a.x - b.x) || (a.order - b.order));

    // consecutive text becomes one text box; pictures sit between
    const blocks = [];
    let lines = [];
    const flush = () => { if (lines.length) { blocks.push(textBlock(docFromBlocks(lines))); lines = []; } };
    for (const it of items) {
      if (it.kind === 'text') lines.push(...it.lines);
      else { flush(); blocks.push(imageBlock(it.asset, it.alt, 'm')); }
    }
    flush();
    // a picture alone on a slide fills it
    const pics = blocks.filter(b => b.type === 'image');
    if (pics.length === 1 && blocks.length === 1) pics[0].size = 'full';
    else if (pics.length > 2) pics.forEach(p => { p.size = 's'; });

    // speaker notes
    let notes = '';
    for (const r of rels.values()) {
      if (!/notesSlide$/.test(r.type)) continue;
      const nx = await readXML(zip, r.target);
      for (const sp of all(nx, 'p:sp')) {
        const ph = all(sp, 'p:ph')[0];
        if (ph?.getAttribute('type') !== 'body') continue;
        notes = all(sp, 'a:p').map(paraText).filter(Boolean).join('\n');
      }
    }
    deck.slides.push({ id: uid(), notes, blocks });
    report.slides++;
  }
  if (!deck.slides.length) throw new Error('empty');
  // The first slide's title is the deck's title slide
  const t0 = deck.slides[0].blocks[0];
  if (t0?.type === 'text' && t0.doc.content?.[0]?.type === 'heading') t0.doc.content[0].attrs.level = 1;
  return { deck, report };
}
