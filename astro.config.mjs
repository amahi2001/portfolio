import { defineConfig } from 'astro/config';

// Static output served by nginx under a strict CSP (script-src 'self';
// style-src 'self'), so nothing may be inlined into the HTML.
export default defineConfig({
  site: 'https://amahi.dev',
  outDir: 'out',
  build: { inlineStylesheets: 'never' },
  // Below these versions the minifier may not fold animation-timeline into the animation shorthand, which browsers
  // reject, silently killing every scroll-driven animation. Safari 16 also makes it write the width queries in the
  // old form, which iPhones stuck on iOS 15 need for the phone layout. scripts/check.mjs checks both.
  vite: { build: { assetsInlineLimit: 0, cssTarget: ['chrome120', 'safari16', 'firefox121'] } },
  devToolbar: { enabled: false },
});
