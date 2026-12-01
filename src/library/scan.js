// ═══════════════════════════════════════════════
//  ClassMap Library: reading a book's barcode with the camera.
//  Uses the browser's own barcode reader (BarcodeDetector) where it has one; elsewhere the
//  Scan button is hidden and the ISBN is typed. The camera picture never leaves the device.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { openDialog, el, $ } from './ui.js';
import { validIsbn, isbn13 } from './books.js';

export const canScan = () => typeof window.BarcodeDetector === 'function' && !!navigator.mediaDevices?.getUserMedia;

// Opens the camera; resolves with an ISBN-13, or null if closed first
export async function scanIsbn() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch {
    return 'no-camera';
  }
  const detector = new window.BarcodeDetector({ formats: ['ean_13'] });
  const video = el('video', { playsinline: true, muted: true, autoplay: true, class: 'lb-scan-video' });
  video.srcObject = stream;
  const body = el('div', { class: 'lb-scan' });
  body.append(video, el('div', { class: 'lb-scan-frame', 'aria-hidden': 'true' }), el('p', { class: 'lb-scan-hint' }, t('Point the camera at the barcode on the back of the book.')));
  let found = null, timer = 0, api = null;
  const stop = () => { clearTimeout(timer); stream.getTracks().forEach(tr => tr.stop()); };
  const look = async () => {
    try {
      if (video.readyState >= 2) {
        for (const code of await detector.detect(video)) {
          const n = String(code.rawValue || '');
          if (/^97[89]/.test(n) && validIsbn(n)) { found = isbn13(n); api?.close(found); return; }
        }
      }
    } catch { /* not ready yet */ }
    timer = setTimeout(look, 180);
  };
  const r = await openDialog({
    title: t('Scan a barcode'), body, className: 'lb-scan-dialog',
    actions: [{ label: t('Type the ISBN instead'), value: null }],
    onOpen: (ov, a) => { api = a; video.play?.().catch(() => {}); look(); },
  });
  stop();
  return r || found || null;
}
