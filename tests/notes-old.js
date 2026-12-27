// Helpers for the tests of Notes moving over from the old Notes (the AFFiNE fork): the pretend
// notebooks (tests/affine-fixture.js), built in Node and written into a page's IndexedDB the way
// AFFiNE's web storage keeps them. Used by notes-n7.spec.js and notes-n8.spec.js.
import * as F from './affine-fixture.js';

// The old Notes' notebooks, written into IndexedDB the way AFFiNE's web storage keeps them (built here,
// in Node, and handed to the page as bytes: any page of the site will do, on any server)
export function oldNotebooks() {
  const enc = nb => ({ id: nb.id, docs: Object.entries(nb.docs).map(([docId, doc]) => [docId, [...F.update(doc)]]) });
  return [enc(F.sampleNotebook()), enc(F.secondNotebook())];
}
export async function writeOld(page, png, where = '/notes/join/') {
  await page.goto(where);      // any page of the site, before Notes opens
  await page.evaluate(async ([books, png]) => {
    const put = (nb, blobs = {}) => new Promise((res, rej) => {
      const r = indexedDB.open('local:workspace:' + nb.id, 4);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('snapshots', { keyPath: 'docId' });
        db.createObjectStore('updates', { keyPath: ['docId', 'createdAt'] }).createIndex('docId', 'docId');
        db.createObjectStore('blobs', { keyPath: 'key' });
        db.createObjectStore('blobData', { keyPath: 'key' });
        db.createObjectStore('clocks', { keyPath: 'docId' });
      };
      r.onsuccess = () => {
        const db = r.result, tx = db.transaction(['snapshots', 'updates', 'blobs', 'blobData'], 'readwrite');
        let n = 0;
        for (const [docId, arr] of nb.docs) {
          const u = new Uint8Array(arr);
          // most documents as a snapshot; one as a snapshot plus later updates, as AFFiNE leaves them
          tx.objectStore('snapshots').put({ docId, bin: u, createdAt: new Date(), updatedAt: new Date() });
          if (docId === 'p1') tx.objectStore('updates').put({ docId, bin: u, createdAt: new Date(Date.now() + ++n) });
        }
        for (const [key, data] of Object.entries(blobs)) {
          tx.objectStore('blobs').put({ key, mime: 'image/png', size: data.length, createdAt: new Date(), deletedAt: null });
          tx.objectStore('blobData').put({ key, data });
        }
        tx.oncomplete = () => { db.close(); res(); };
        tx.onerror = () => rej(tx.error);
      };
      r.onerror = () => rej(r.error);
    });
    await put(books[0], { img1: new Uint8Array(png) });
    await put(books[1]);
  }, [oldNotebooks(), png]);
}
