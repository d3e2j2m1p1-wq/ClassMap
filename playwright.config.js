import { defineConfig } from '@playwright/test';

// Two local servers: the app (Vite) and the Cloudflare Worker that relays "Send & receive"
// (wrangler dev runs it on this computer — no Cloudflare account needed).

// Pixel and Slides are retiring (Dec 2026) and get no more changes, so their own tests (about 250 of them,
// and the two @speed tests) run only when asked: CM_ALL_TESTS=1, which the deploy scripts' -Full sets.
// The tests that they're unlisted (pixel-sunset, slides-sunset), and every test of the other apps that
// sends to or takes from them, still run every time.
export const RETIRED_TESTS = /[\\/](pixel\d*|pixel-(?!sunset)[\w-]+|phone-pixel|paint\d*|slides(-(?!sunset)[\w-]+)?|phone-slides)\.spec\.js$/;

export default defineConfig({
  testDir: './tests',
  testIgnore: process.env.CM_ALL_TESTS ? [] : [RETIRED_TESTS],
  timeout: 30000,
  use: { baseURL: 'http://localhost:5199/', viewport: { width: 1280, height: 800 } },
  webServer: [
    {
      command: 'npm run dev -- --port 5199 --strictPort',
      url: 'http://localhost:5199/',
      reuseExistingServer: true,
      env: { VITE_GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com', VITE_CLASSROOM_IMPORT: 'on', VITE_SHARE_URL: 'ws://127.0.0.1:8799/api/share/', VITE_TERMS_DEFAULT: 'class' },
    },
    {
      // GOOGLE_OAUTH_FAKE: the worker's Google sign-in stands in for Google (tests/google-stay.spec.js)
      command: 'npm run build && npx wrangler dev --port 8799 --ip 127.0.0.1 --var GOOGLE_OAUTH_FAKE:1',
      url: 'http://127.0.0.1:8799/',
      env: { VITE_TERMS_DEFAULT: 'class', VITE_GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com' },
      reuseExistingServer: true,
      timeout: 120000,
    },
  ],
});
