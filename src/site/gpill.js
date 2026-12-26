// ═══════════════════════════════════════════════
//  The Google Drive pill in every app's header (src/site/appbar.js mounts it; src/site/drivestatus.js
//  says what to show). One place to see, at a glance:
//    G Connect Drive · G Connected · G Synced ● · G Uploading… ↑ · G Downloading… ↓ · G Offline ●
//    G Sign in again ● · G Try again ● · G Check sync ●
//  Not connected, a tap connects. Otherwise a tap opens a small menu: the account, when it last
//  synced, Sync now, turning this app's saving on, and Sign out on this device.
//  On a phone it is just the G with its dot or arrow.
// ═══════════════════════════════════════════════
import { driveReady, driveView, onDrive, resetDrive, checkConnection } from './drivestatus.js';
import { forgetAccount } from './account.js';
import { disconnectGoogle } from './gtoken.js';
import './gpill.css';

const S = {
  en: {
    off: 'Connect Drive', connected: 'Connected', synced: 'Synced', up: 'Uploading…', down: 'Downloading…', checking: 'Checking…',
    offline: 'Offline', reconnect: 'Sign in again', error: 'Try again', waiting: 'Check sync', connecting: 'Connecting…',
    offTitle: 'Connect Google Drive: keep your work in your own Drive and use it on any device',
    title: 'Google Drive', just: 'just now', min: n => `${n} min ago`, hr: n => `${n} h ago`, lastSynced: t => `Last synced ${t}`,
    syncNow: 'Sync now', signOut: 'Sign out on this device', reconnectBtn: 'Sign in again', tryAgain: 'Try again',
    sure: 'Sign out on this device? Your work stays here, and your Drive copy stays in your Drive.', yes: 'Sign out', cancel: 'Cancel',
    offlineNote: 'No internet right now. Your changes are safe here and sync when you\'re back online.',
    reconnectNote: 'The connection to Google ended. Sign in again to keep syncing.',
    errorNote: 'The last sync didn\'t work. Your changes are safe on this device.',
    waitingNote: 'Something was changed on two devices. Sync now to choose what to keep.',
    turnOn: { classes: 'Save Seating charts to Drive', library: 'Sync Library with Drive', decks: '', notes: 'Save Notes to Drive' },
    notOn: { classes: 'Seating charts isn\'t saving to Drive yet.', library: 'Library isn\'t syncing with Drive yet.', decks: 'Save a deck to Drive, or open one, from Share and Open.', notes: 'Notes isn\'t saving to Drive yet.' },
  },
  es: {
    off: 'Conectar Drive', connected: 'Conectado', synced: 'Sincronizado', up: 'Subiendo…', down: 'Descargando…', checking: 'Comprobando…',
    offline: 'Sin conexión', reconnect: 'Reconectar', error: 'Reintentar', waiting: 'Revisar', connecting: 'Conectando…',
    offTitle: 'Conectar Google Drive: guarda tu trabajo en tu propio Drive y úsalo en cualquier dispositivo',
    title: 'Google Drive', just: 'ahora mismo', min: n => `hace ${n} min`, hr: n => `hace ${n} h`, lastSynced: t => `Última sincronización: ${t}`,
    syncNow: 'Sincronizar ahora', signOut: 'Cerrar sesión en este dispositivo', reconnectBtn: 'Volver a iniciar sesión', tryAgain: 'Reintentar',
    sure: '¿Cerrar sesión en este dispositivo? Tu trabajo se queda aquí, y la copia de tu Drive se queda en tu Drive.', yes: 'Cerrar sesión', cancel: 'Cancelar',
    offlineNote: 'No hay internet ahora. Tus cambios están a salvo aquí y se sincronizan cuando vuelvas a tener conexión.',
    reconnectNote: 'La conexión con Google terminó. Vuelve a iniciar sesión para seguir sincronizando.',
    errorNote: 'La última sincronización no funcionó. Tus cambios están a salvo en este dispositivo.',
    waitingNote: 'Algo cambió en dos dispositivos. Sincroniza ahora para elegir qué guardar.',
    turnOn: { classes: 'Guardar Mapas de asientos en Drive', library: 'Sincronizar Biblioteca con Drive', decks: '', notes: 'Guardar Notas en Drive' },
    notOn: { classes: 'Mapas de asientos aún no se guarda en Drive.', library: 'Biblioteca aún no se sincroniza con Drive.', decks: 'Guarda una presentación en Drive, o abre una, desde Compartir y Abrir.', notes: 'Notas aún no se guarda en Drive.' },
  },
};
const lang = () => { const l = document.documentElement.lang || ''; return /^es/i.test(l) ? 'es' : 'en'; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const G = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.7l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';
const ARROW = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 10V2M2.5 5.5 6 2l3.5 3.5"/></svg>';
const SPIN = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10 6a4 4 0 1 1-1.2-2.85"/></svg>';

export function ago(ms, L = lang()) {
  const s = S[L], m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return s.just;
  if (m < 60) return s.min(m);
  if (m < 24 * 60) return s.hr(Math.round(m / 60));
  return new Date(ms).toLocaleDateString(L === 'es' ? 'es' : 'en', { month: 'short', day: 'numeric' });
}

export function mountDrivePill(el) {
  if (!el || !driveReady()) return null;
  let open = false, asking = false;
  el.classList.add('cm-gpill-wrap');

  const close = () => { if (!open) return; open = false; asking = false; paint(); };
  const outside = e => { if (!el.contains(e.target)) close(); };
  document.addEventListener('pointerdown', outside, true);

  function paint() {
    const L = lang(), s = S[L], v = driveView();
    const label = s[v.kind];
    const mark = v.kind === 'up' || v.kind === 'down' ? `<i class="cm-gpill-arrow">${ARROW}</i>`
      : v.kind === 'checking' || v.kind === 'connecting' ? `<i class="cm-gpill-spin">${SPIN}</i>`
      : v.kind === 'off' ? '' : '<i class="cm-gpill-dot"></i>';
    const title = v.kind === 'off' ? s.offTitle : `${s.title}: ${label}${v.email ? ' · ' + v.email : ''}`;
    let menu = '';
    if (open && v.kind !== 'off') {
      const note = v.kind === 'offline' ? s.offlineNote : v.kind === 'reconnect' ? s.reconnectNote : v.kind === 'error' ? s.errorNote : v.kind === 'waiting' ? s.waitingNote
        : !v.on ? (s.notOn[v.what] || '') : '';
      const when = v.on && v.last ? `<p class="cm-gpill-when" data-gp="when">${esc(s.lastSynced(ago(v.last, L)))}</p>` : '';
      const turnOn = !v.on && v.connect && s.turnOn[v.what] ? `<button type="button" class="cm-gpill-main" data-gp="turnon">${esc(s.turnOn[v.what])}</button>` : '';
      const main = v.kind === 'reconnect' && v.connect ? `<button type="button" class="cm-gpill-main" data-gp="connect">${esc(s.reconnectBtn)}</button>`
        : v.on && v.syncNow && v.kind !== 'offline' ? `<button type="button" class="cm-gpill-main" data-gp="sync">${esc(v.kind === 'error' ? s.tryAgain : s.syncNow)}</button>` : turnOn;
      menu = `<div class="cm-gpill-menu" role="dialog" aria-label="${s.title}">
          <p class="cm-gpill-head">${G}<b>${s.title}</b></p>
          ${v.email ? `<p class="cm-gpill-email" data-gp="email">${esc(v.email)}</p>` : ''}
          ${when}
          ${note ? `<p class="cm-gpill-note">${esc(note)}</p>` : ''}
          ${main}
          ${asking
            ? `<div class="cm-gpill-sure"><p>${esc(s.sure)}</p><div><button type="button" data-gp="cancel">${esc(s.cancel)}</button><button type="button" class="cm-gpill-danger" data-gp="yes">${esc(s.yes)}</button></div></div>`
            : `<button type="button" class="cm-gpill-out" data-gp="out">${esc(s.signOut)}</button>`}
        </div>`;
    }
    el.innerHTML = `<button type="button" class="cm-gpill" data-kind="${v.kind}" data-gp="pill" ${v.kind === 'off' ? '' : `aria-haspopup="dialog" aria-expanded="${open}"`} aria-label="${esc(title)}" title="${esc(title)}">${G}<span class="cm-gpill-label">${esc(label)}</span>${mark}</button>${menu}`;
  }

  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-gp]');
    if (!b) return;
    const v = driveView(), what = b.dataset.gp;
    if (what === 'pill') {
      if (v.kind === 'off') { v.connect?.(); return; }
      open = !open; asking = false; paint();
      if (open) el.querySelector('.cm-gpill-main, .cm-gpill-out')?.focus();
      return;
    }
    if (what === 'sync') { close(); v.syncNow?.(); }
    else if (what === 'connect' || what === 'turnon') { close(); v.connect?.(); }
    else if (what === 'out') { asking = true; paint(); el.querySelector('[data-gp="cancel"]')?.focus(); }
    else if (what === 'cancel') { asking = false; paint(); }
    else if (what === 'yes') {
      close();
      await disconnectGoogle();   // the lasting connection ends (and Google cancels the key)
      forgetAccount();            // every app on this device stops saving to Drive
      resetDrive();
      void checkConnection();
    }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { close(); el.querySelector('.cm-gpill')?.focus(); } });

  onDrive(paint);
  // the language can change on the spot (Seating, Library); "2 min ago" moves on by itself
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  setInterval(() => { if (open) paint(); }, 30000);
  paint();
  return { repaint: paint };
}
