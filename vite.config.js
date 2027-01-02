import { defineConfig } from 'vite';
import { resolve } from 'path';
import { readdirSync, existsSync } from 'fs';

// Every guide page: guides/<name>/index.html
const guides = Object.fromEntries(
  readdirSync(resolve(__dirname, 'guides'), { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(resolve(__dirname, 'guides', d.name, 'index.html')))
    .map(d => ['guide-' + d.name, resolve(__dirname, 'guides', d.name, 'index.html')])
);
// Every Spanish page: es/<…>/index.html (made by tools/es-pages.mjs)
const spanish = Object.fromEntries(
  readdirSync(resolve(__dirname, 'es'), { recursive: true })
    .filter(f => /(^|[\\/])index\.html$/.test(f))
    .map(f => ['es-' + (f.replace(/[\\/]?index\.html$/, '').replace(/[\\/]/g, '-') || 'root'), resolve(__dirname, 'es', f)])
);

export default defineConfig({
  // ClassMap Library · My collection is Vetro's React code: JSX, "@/…" imports, and stand-ins for
  // the two Next.js modules it uses (src/collection/shims). Nothing else on the site uses these.
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: [
      { find: /^@\//, replacement: resolve(__dirname, 'src/collection') + '/' },
      { find: /^next\/link$/, replacement: resolve(__dirname, 'src/collection/shims/next-link.tsx') },
      { find: /^next\/navigation$/, replacement: resolve(__dirname, 'src/collection/shims/next-navigation.ts') },
    ],
  },
  // Relative paths, so the built site works in any folder
  base: './',
  // The dev server (and so the tests) prepares these big libraries when it starts, instead of the
  // first time a page asks for one (which reloads the page halfway through, e.g. a PDF import).
  optimizeDeps: {
    // onnxruntime (Remove background in Slides) finds its .wasm file next to itself, so it is served as it is
    exclude: ['onnxruntime-web'],
    include: ['jszip', 'pdfjs-dist/legacy/build/pdf.mjs', 'mammoth/mammoth.browser.js', 'modern-screenshot', 'pdf-lib', 'qrcode-generator',
      // the new Notes' editor (Tiptap): prepared when the dev server starts, so finding it later can't
      // reload every open page in the middle of the tests
      '@tiptap/core', '@tiptap/starter-kit', '@tiptap/extension-collaboration', '@tiptap/extension-list',
      '@tiptap/extension-image', '@tiptap/extension-table', '@tiptap/extensions', '@tiptap/suggestion', '@tiptap/y-tiptap'],
  },
  build: {
    outDir: 'dist',
    // One JS file and one CSS file per page, with a content hash in their names. A new release
    // gets new names, so browsers and the service worker never mix old and new code.
    assetsInlineLimit: 0,
    rollupOptions: {
      // framer-motion (My collection) marks its files "use client" for Next.js; that means nothing here
      onwarn(w, warn) { if (w.code !== 'MODULE_LEVEL_DIRECTIVE') warn(w); },
      input: {
        home: resolve(__dirname, 'index.html'),              // public home page →  /
        app: resolve(__dirname, 'app/index.html'),            // the app          →  /app/
        apps: resolve(__dirname, 'apps/index.html'),          // every app to try →  /apps/
        privacy: resolve(__dirname, 'privacy/index.html'),    // privacy policy   →  /privacy/
        guides: resolve(__dirname, 'guides/index.html'),      // guides list      →  /guides/
        contact: resolve(__dirname, 'contact/index.html'),    // contact page     →  /contact/
        seatingmaker: resolve(__dirname, 'seating-chart-maker/index.html'), // the seating chart maker page (for search) → /seating-chart-maker/
        pixel: resolve(__dirname, 'pixel/index.html'),        // ClassMap Pixel   →  /pixel/
        slides: resolve(__dirname, 'slides/index.html'),      // ClassMap Slides  →  /slides/
        library: resolve(__dirname, 'library/index.html'),    // ClassMap Library →  /library/
        grab: resolve(__dirname, 'grab/index.html'),          // From ClassMap, for Notes → /grab/
        notes: resolve(__dirname, 'notes/index.html'), // Notes (src/notes/) → /notes/ (took over from the AFFiNE fork in N8)
        notesjoin: resolve(__dirname, 'notes/join/index.html'), // its live boards' join page → /notes/join/
        newnotes: resolve(__dirname, 'new-notes/index.html'), // the old hidden address: goes on to /notes/
        newnotesjoin: resolve(__dirname, 'new-notes/join/index.html'), // → /notes/join/
        collection: resolve(__dirname, 'library/collection/index.html'), // the old My collection address: forwards to /library/
        ...guides,                                            // each guide       →  /guides/<name>/
        ...spanish,                                           // Spanish pages    →  /es/guias/…, /es/privacidad/, /es/contacto/
      },
    },
  },
});
