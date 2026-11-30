// ═══════════════════════════════════════════════
//  SETTINGS
// ═══════════════════════════════════════════════
// Google sign-in + Drive sync. Put your OAuth client ID in a `.env` file at the project root:
//   VITE_GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
// (see GOOGLE_SETUP.md). Without it, the sign-in button simply doesn't appear.
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// Google Classroom import has its own switch: it needs the Classroom API and Google's longer
// review, so it stays hidden until VITE_CLASSROOM_IMPORT=on is set (as a build variable on Cloudflare).
export const CLASSROOM_IMPORT = GOOGLE_CLIENT_ID && /^(on|true|1|yes)$/i.test(import.meta.env.VITE_CLASSROOM_IMPORT || '');

// The file ClassMap keeps in the teacher's Google Drive
export const DRIVE_FILE_NAME = 'ClassMap data.json';

// Google Picker (ClassMap Slides: "Open from Google Drive" for any PowerPoint, Word, PDF, Google
// Doc or Google Slides file). Both are optional and not secret (see GOOGLE_SETUP.md, step 7):
//   VITE_GOOGLE_API_KEY=AIza…     an API key restricted to the Picker API and to this site
//   VITE_GOOGLE_APP_ID=123456789012  the Cloud project's number
// Without them, Slides still saves decks to Drive and opens the decks it saved there.
export const GOOGLE_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY || '';
export const GOOGLE_APP_ID = import.meta.env.VITE_GOOGLE_APP_ID || '';
