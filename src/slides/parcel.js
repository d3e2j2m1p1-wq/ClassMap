// ═══════════════════════════════════════════════
//  ClassMap Slides: what comes over from the other ClassMap apps (Grab from, Send to), as slides
//  and blocks. The parcels themselves are made by the shared catalog (src/site/catalog.js).
//    picture  → a picture (on its own slide, with its name as the title, when it was sent)
//    names    → a name picker that follows the list, or the names as a bulleted list
//    book     → a book slide: title, author, cover, level, pages, year
//    outline  → slides, a heading each (a Notes page), the way pasted text becomes slides
//  Another deck's slides are copied in by the editor (applyParcel in editor.js).
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { textBlock, imageBlock, textDoc, uid } from './model.js';

const text = s => (s ? [{ type: 'text', text: s }] : undefined);
const para = s => ({ type: 'paragraph', ...(s ? { content: text(s) } : {}) });
const heading = (level, s) => ({ type: 'heading', attrs: { level, align: null }, ...(s ? { content: text(s) } : {}) });
const bullets = items => ({ type: 'bullet_list', content: items.map(s => ({ type: 'list_item', content: [para(s)] })) });
const slide = (blocks, notes = '') => ({ id: uid(), notes, blocks });

export const pictureBlock = (p, asset, size = 'l') => ({ ...imageBlock(asset, p.alt || '', size), ...(p.pixel ? { pixel: true } : {}) });
// names from a list follow it; names from anywhere else (a Notes page) are typed into the picker
export const pickerBlock = p => ({ id: uid(), type: 'picker', classId: p.id || '', names: p.id ? '' : p.names.join('\n'), size: 'm' });
export const namesText = p => textBlock(textDoc(heading(2, p.title), p.names.length ? bullets(p.names) : para()));

export function pictureSlide(p, asset) {
  return slide([textBlock(textDoc(heading(2, p.title || ''))), pictureBlock(p, asset)]);
}
export function namesSlide(p, as) {
  if (as === 'text') return slide([namesText(p)]);
  return slide([textBlock(textDoc(heading(2, p.title || ''))), pickerBlock(p)]);
}
export function bookSlide(p, asset) {
  const by = p.authors?.length ? t('by {}', p.authors.join(', ')) : '';
  const facts = [p.level ? t('Level: {}', p.level) : '', p.pages ? t('Pages: {}', p.pages) : '', p.year ? t('Published: {}', p.year) : ''].filter(Boolean);
  return slide([
    textBlock(textDoc(heading(2, p.title), ...(p.subtitle ? [para(p.subtitle)] : []), ...(by ? [para(by)] : []))),
    ...(asset ? [imageBlock(asset, t('The cover of {}', p.title), 'm')] : []),
    ...(facts.length ? [{ id: uid(), type: 'card', tone: 'plain', doc: textDoc(...facts.map(para)) }] : []),
  ], t('From ClassMap Library.'));
}
