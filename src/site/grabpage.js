// ═══════════════════════════════════════════════
//  /grab/: the From ClassMap picker (grab.js) as a page of its own, for ClassMap Notes. Notes is
//  built from another repository, so it shows this page over itself in a frame (same site) and gets
//  back what was picked as a message: { type: 'cm-grab', parcel, as } (parcel: null when closed).
//  Nothing leaves the browser: the parcel goes from this frame to the page around it.
//    ?for=notes   what Notes can take: a list as a checklist or names, a deck as an outline
// ═══════════════════════════════════════════════
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import { grabFrom } from './grab.js';

const FOR = {
  notes: { apps: ['seating', 'slides', 'library', 'pixel'], uses: { list: ['todo', 'text'], deck: ['outline'], book: ['book', 'picture'] } },
};
const q = new URLSearchParams(location.search);
const host = FOR[q.get('for')] || FOR.notes;
const reply = msg => { try { (window.parent === window ? window.opener : window.parent)?.postMessage({ type: 'cm-grab', ...msg }, location.origin); } catch { /* no page around it */ } };

grabFrom({ apps: host.apps, uses: host.uses })
  .then(r => reply({ parcel: r ? { ...r.parcel, as: r.as } : null, as: r?.as || '' }))
  .catch(() => reply({ parcel: null, as: '' }));
