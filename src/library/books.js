// ═══════════════════════════════════════════════
//  ClassMap Library: ISBNs and Open Library's answers, as plain functions.
//  Used by the page (src/library) and by ClassMap's worker (/api/books), so both read
//  Open Library the same way and pass on only the few fields Library keeps.
// ═══════════════════════════════════════════════

// ── ISBNs ──
// '0-439-02348-3', 'ISBN 978 0 439 02348 1' → digits (and a final X) only
export const cleanIsbn = s => String(s ?? '').toUpperCase().replace(/^\s*ISBN(?:-1[03])?:?/, '').replace(/[^0-9X]/g, '');

export function validIsbn(s) {
  const d = cleanIsbn(s);
  if (/^\d{9}[\dX]$/.test(d)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += (d[i] === 'X' ? 10 : +d[i]) * (10 - i);
    return sum % 11 === 0;
  }
  if (/^97[89]\d{10}$/.test(d)) {
    let sum = 0;
    for (let i = 0; i < 13; i++) sum += +d[i] * (i % 2 ? 3 : 1);
    return sum % 10 === 0;
  }
  return false;
}

// Every ISBN as 13 digits, so the same book is found however its number was typed
export function isbn13(s) {
  const d = cleanIsbn(s);
  if (!validIsbn(d)) return '';
  if (d.length === 13) return d;
  const core = '978' + d.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += +core[i] * (i % 2 ? 3 : 1);
  return core + ((10 - (sum % 10)) % 10);
}

// Something typed in the Find box: an ISBN, or words to search for
export const looksLikeIsbn = s => /^[\s\d-]{9,}[\dXx]?$/.test(String(s ?? '').replace(/^\s*isbn:?/i, '').trim()) && cleanIsbn(s).length >= 10;

// ── Open Library ──
export const OL = 'https://openlibrary.org';
export const OL_COVERS = 'https://covers.openlibrary.org';
export const isbnUrl = isbn => `${OL}/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
export const searchUrl = q => `${OL}/search.json?q=${encodeURIComponent(q)}&limit=12&fields=key,title,subtitle,author_name,isbn,cover_i,first_publish_year,number_of_pages_median,subject,publisher`;
export const coverUrl = id => `${OL_COVERS}/b/id/${id}-M.jpg`;

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = v => (Number.isFinite(+v) && +v > 0 && +v < 100000 ? Math.round(+v) : null);
const coverIdFrom = v => {
  const m = /\/b\/id\/(\d{1,12})-/.exec(String(v || ''));
  return m ? +m[1] : null;
};

// One book from /api/books?…jscmd=data → { title, subtitle, authors, publisher, year, pages, isbn, coverId, subjects }
export function fromIsbnAnswer(json, isbn) {
  const o = json && (json[`ISBN:${isbn}`] || Object.values(json)[0]);
  if (!o || !str(o.title)) return null;
  const year = /\b(1[5-9]\d\d|20\d\d)\b/.exec(String(o.publish_date || ''));
  return {
    title: str(o.title),
    subtitle: str(o.subtitle),
    authors: (Array.isArray(o.authors) ? o.authors : []).map(a => str(a?.name, 120)).filter(Boolean).slice(0, 6),
    publisher: str(o.publishers?.[0]?.name, 120),
    year: year ? +year[1] : null,
    pages: num(o.number_of_pages),
    isbn: isbn13(isbn) || cleanIsbn(isbn),
    coverId: coverIdFrom(o.cover?.medium || o.cover?.large || o.cover?.small),
    subjects: (Array.isArray(o.subjects) ? o.subjects : []).map(s => str(s?.name ?? s, 80)).filter(Boolean).slice(0, 20),
  };
}

// The search's answer → a short list of books, the same shape
export function fromSearchAnswer(json) {
  const docs = Array.isArray(json?.docs) ? json.docs : [];
  return docs.filter(d => str(d?.title)).slice(0, 12).map(d => {
    const isbns = (Array.isArray(d.isbn) ? d.isbn : []).map(cleanIsbn).filter(validIsbn);
    return {
      title: str(d.title),
      subtitle: str(d.subtitle),
      authors: (Array.isArray(d.author_name) ? d.author_name : []).map(a => str(a, 120)).filter(Boolean).slice(0, 6),
      publisher: str(Array.isArray(d.publisher) ? d.publisher[0] : '', 120),
      year: num(d.first_publish_year),
      pages: num(d.number_of_pages_median),
      isbn: isbn13(isbns.find(i => i.length === 13) || isbns[0] || ''),
      coverId: Number.isInteger(d.cover_i) && d.cover_i > 0 ? d.cover_i : null,
      subjects: (Array.isArray(d.subject) ? d.subject : []).map(s => str(s, 80)).filter(Boolean).slice(0, 20),
    };
  });
}

// ── Genres ──
// Open Library's subjects are many and messy ("Juvenile fiction", "Wizards -- Fiction"…);
// a few plain genres are picked out of them for the teacher to keep or change.
export const GENRES = [
  ['Picture books', /picture books?|board books?/i],
  ['Graphic novels', /graphic novels?|comics?\b|manga/i],
  ['Poetry', /poetry|poems|verse/i],
  ['Fantasy', /fantasy|magic|wizard|dragon/i],
  ['Science fiction', /science fiction|space|robots?\b/i],
  ['Mystery', /myster|detective/i],
  ['Adventure', /adventure/i],
  ['Humor', /humou?r|funny|jokes/i],
  ['Historical fiction', /historical fiction/i],
  ['Animals', /animals?|dogs?\b|cats?\b|horses?\b/i],
  ['Sports', /sports?|soccer|baseball|basketball|football/i],
  ['Friendship', /friendship/i],
  ['Family', /famil(y|ies)/i],
  ['Biography', /biograph|autobiograph/i],
  ['History', /^history|history$|world war/i],
  ['Science', /^science$|nature|biology|chemistry|physics/i],
  ['Scary', /horror|ghost|scary/i],
];
export function genresFrom(subjects) {
  const out = [];
  for (const [g, re] of GENRES) if (subjects.some(s => re.test(s))) out.push(g);
  return out.slice(0, 3);
}
