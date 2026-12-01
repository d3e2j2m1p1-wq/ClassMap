// ═══════════════════════════════════════════════
//  ClassMap Library: "Book talk" slides. A short deck about one book, made straight into
//  ClassMap Slides on this device (same site, same browser storage): the title, the cover with
//  the book's level and genres, questions to talk about with a timer, and a class vote.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { newDeck, textBlock, imageBlock, textDoc, uid } from '../slides/model.js';
import { saveDeck, putAsset } from '../slides/store.js';
import { coverBlob } from './store.js';
import { genreWord } from './common.js';

const text = s => (s ? [{ type: 'text', text: s }] : undefined);
const para = s => ({ type: 'paragraph', ...(s ? { content: text(s) } : {}) });
const heading = (level, s) => ({ type: 'heading', attrs: { level, align: null }, content: text(s) });
const bullets = items => ({ type: 'bullet_list', content: items.map(s => ({ type: 'list_item', content: [para(s)] })) });
const slide = (blocks, notes = '') => ({ id: uid(), notes, blocks });

// → the new deck's id
export async function bookTalk(b) {
  const title = t('Book talk: {}', b.title);
  const deck = newDeck({ title });
  const by = b.authors.length ? t('by {}', b.authors.join(', ')) : '';
  const facts = [b.level ? t('Level: {}', b.level) : '', b.genres.length ? t('Genres: {}', b.genres.map(genreWord).join(', ')) : '', b.pages ? t('Pages: {}', b.pages) : '', b.year ? t('Published: {}', b.year) : ''].filter(Boolean);
  const blob = b.cover ? await coverBlob(b.cover) : null;
  const asset = blob ? await putAsset(blob) : null;
  deck.slides = [
    slide([textBlock(textDoc(heading(1, b.title), para(by)))], t('Made from ClassMap Library.')),
    slide([
      textBlock(textDoc(heading(2, t('About the book')))),
      ...(asset ? [imageBlock(asset, t('The cover of {}', b.title), 'm')] : []),
      { id: uid(), type: 'card', tone: 'plain', doc: textDoc(...(facts.length ? facts.map(para) : [para(by || b.title)])) },
    ]),
    slide([
      textBlock(textDoc(heading(2, t('Talk about it')), bullets([
        t('Who is the main character? What do they want?'),
        t('What problem do they face?'),
        t('Which part surprised you, and why?'),
        t('What would you ask the author?'),
      ]))),
      { id: uid(), type: 'timer', seconds: 180, label: t('Talk with a partner') },
    ]),
    slide([
      textBlock(textDoc(heading(2, t('Would you recommend it?')), para(t('Vote, then tell us why.')))),
      { id: uid(), type: 'tally', options: [t('Yes!'), t('Maybe'), t('Not for me')] },
    ]),
  ];
  await saveDeck(deck);
  return deck.id;
}
