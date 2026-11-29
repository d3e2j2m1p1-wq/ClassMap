// ═══════════════════════════════════════════════
//  ClassMap Slides: embeds. A link becomes { provider, src } — the address to show inside the
//  slide. Nothing is loaded until someone taps the cover, because loading a video or a board
//  tells that company the viewer's internet address. YouTube uses its privacy-enhanced player.
// ═══════════════════════════════════════════════
export const PROVIDERS = {
  youtube: 'YouTube (Google)', vimeo: 'Vimeo', loom: 'Loom', figma: 'Figma', framer: 'Framer', miro: 'Miro',
  airtable: 'Airtable', drive: 'Google Drive', docs: 'Google Docs', forms: 'Google Forms', codepen: 'CodePen',
  codesandbox: 'CodeSandbox', stackblitz: 'StackBlitz', typeform: 'Typeform', hubspot: 'HubSpot', calendly: 'Calendly',
  canva: 'Canva', web: '',
};
// What kind of thing it is, for the cover
const KIND = { youtube: 'video', vimeo: 'video', loom: 'video', forms: 'form', typeform: 'form', hubspot: 'form', calendly: 'booking page',
  codepen: 'code', codesandbox: 'code', stackblitz: 'code', figma: 'design', framer: 'site', miro: 'board', airtable: 'table', canva: 'design' };
export const embedKind = p => KIND[p] || 'page';

const ytTime = t => { if (!t) return 0; if (/^\d+$/.test(t)) return +t; const m = t.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

// → { provider, src, url, host } or null when it isn't a web address
export function parseEmbed(raw) {
  let u;
  const text = String(raw || '').trim();
  const iframe = text.match(/<iframe[^>]+src=["']([^"']+)["']/i);   // someone pasted embed code
  try { u = new URL(iframe ? iframe[1] : /^https?:\/\//i.test(text) ? text : 'https://' + text); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
  u.protocol = 'https:';
  const h = u.hostname.replace(/^www\.|^m\./, ''), p = u.pathname, q = u.searchParams;
  const out = (provider, src) => ({ provider, src, url: u.href, host: u.hostname });
  // YouTube
  if (h === 'youtu.be' || h.endsWith('youtube.com') || h.endsWith('youtube-nocookie.com')) {
    const id = h === 'youtu.be' ? p.slice(1) : q.get('v') || (p.match(/^\/(?:embed|shorts|live|v)\/([\w-]+)/) || [])[1];
    if (id && /^[\w-]{6,}$/.test(id)) {
      const start = ytTime(q.get('t') || q.get('start'));
      return out('youtube', `https://www.youtube-nocookie.com/embed/${id}?rel=0${start ? '&start=' + start : ''}`);
    }
    const list = q.get('list');
    if (list) return out('youtube', `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}`);
  }
  if (h === 'vimeo.com' || h === 'player.vimeo.com') {
    const id = (p.match(/(\d{6,})/) || [])[1];
    if (id) return out('vimeo', `https://player.vimeo.com/video/${id}?dnt=1`);
  }
  if (h === 'loom.com') { const id = (p.match(/\/(?:share|embed)\/([\w-]+)/) || [])[1]; if (id) return out('loom', `https://www.loom.com/embed/${id}`); }
  if (h === 'figma.com') return out('figma', `https://www.figma.com/embed?embed_host=classmap&url=${encodeURIComponent(u.href)}`);
  if (h === 'framer.com' || h.endsWith('.framer.website') || h.endsWith('.framer.app') || h.endsWith('.framer.ai')) return out('framer', u.href);
  if (h === 'miro.com') { const id = (p.match(/\/app\/(?:board|live-embed)\/([^/]+)/) || [])[1]; if (id) return out('miro', `https://miro.com/app/live-embed/${id}/`); }
  if (h === 'airtable.com') return out('airtable', `https://airtable.com/embed${p.replace(/^\/embed/, '')}${u.search}`);
  if (h === 'drive.google.com') { const id = (p.match(/\/file\/d\/([\w-]+)/) || [])[1] || q.get('id'); if (id) return out('drive', `https://drive.google.com/file/d/${id}/preview`); }
  if (h === 'docs.google.com') {
    if (p.startsWith('/forms/')) { const f = new URL(u.href); f.searchParams.set('embedded', 'true'); f.pathname = f.pathname.replace(/\/(edit|viewform)?$/, '/viewform'); return out('forms', f.href); }
    const m = p.match(/^\/(document|spreadsheets|presentation|drawings)\/d\/([\w-]+)/);
    if (m) return out('docs', `https://docs.google.com/${m[1]}/d/${m[2]}/${m[1] === 'presentation' ? 'embed' : 'preview'}`);
  }
  if (h === 'forms.gle') return out('forms', u.href);
  if (h === 'codepen.io') { const m = p.match(/^\/([\w-]+)\/(?:pen|embed|full|details)\/([\w-]+)/); if (m) return out('codepen', `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result`); }
  if (h === 'codesandbox.io') { const id = (p.match(/\/(?:s|embed|p\/sandbox|p\/devbox)\/([\w-]+)/) || [])[1]; if (id) return out('codesandbox', `https://codesandbox.io/embed/${id}`); }
  if (h === 'stackblitz.com') { const f = new URL(u.href); f.searchParams.set('embed', '1'); return out('stackblitz', f.href); }
  if (h.endsWith('typeform.com')) return out('typeform', u.href);
  if (h === 'share.hsforms.com' || h.endsWith('hsforms.com') || h.endsWith('hubspot.com')) return out('hubspot', u.href);
  if (h === 'calendly.com') { const f = new URL(u.href); f.searchParams.set('embed_type', 'Inline'); f.searchParams.set('embed_domain', 'classmap.dev'); return out('calendly', f.href); }
  if (h === 'canva.com') { const f = new URL(u.href); if (/\/design\//.test(p)) { f.pathname = f.pathname.replace(/\/(edit|view)?$/, '/view'); f.search = '?embed'; } return out('canva', f.href); }
  return out('web', u.href);
}
// The company named on the cover
export const providerName = e => PROVIDERS[e.provider] || e.host?.replace(/^www\./, '') || '';
