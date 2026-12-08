// ═══════════════════════════════════════════════
//  This device's name ("Laptop", "iPad"…), so sync can say where a copy of a list came from.
//  A guess from the browser until you change it (⚙ → Before sync). Saved on this device only.
// ═══════════════════════════════════════════════
const KEY = 'cm-device-name';

export function guessDeviceName(ua = navigator.userAgent || '', platform = navigator.platform || '', touch = navigator.maxTouchPoints || 0) {
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'iPad';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/CrOS/.test(ua)) return 'Chromebook';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet';
  if (/Mac/.test(platform) || /Macintosh/.test(ua)) return 'Mac';
  if (/Win/.test(platform) || /Windows/.test(ua)) return 'Windows computer';
  if (/Linux/.test(platform)) return 'Linux computer';
  return 'This device';
}
export function deviceName() {
  try { const n = (localStorage.getItem(KEY) || '').trim(); if (n) return n.slice(0, 30); } catch { /* blocked */ }
  return guessDeviceName();
}
export function setDeviceName(name) {
  const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 30);
  try { if (n) localStorage.setItem(KEY, n); else localStorage.removeItem(KEY); } catch { /* blocked */ }
  return deviceName();
}
