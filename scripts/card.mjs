// Draws the share card from the lead in profile.ts: the dusk harbor, the name and the lead.
//     bun scripts/card.mjs
// Run it again after changing the lead.
import { chromium } from 'playwright';
import { profile as p } from '../src/data/profile';

const html = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family:Pixelify; src:url(/assets/pixelify.woff2); font-weight:400 700; }
  @font-face { font-family:VT323; src:url(/assets/vt323.woff2); }
  body { margin:0; width:1200px; height:630px; position:relative; overflow:hidden; color:#f5f8e8; font-variant-ligatures:none;
    background:url(/assets/surface.webp) 50% -148px / 1536px auto; image-rendering:pixelated; }
  body > * { position:absolute; margin:0; }
  .hud { font:28px/1 VT323; letter-spacing:.32em; text-transform:uppercase; white-space:nowrap; }
  h1 { top:96px; width:100%; text-align:center; font:700 151px/1 Pixelify; letter-spacing:-.035em; color:#102941; text-shadow:-3px 2px 0 #ff6b7a99, 3px -2px 0 #4de3ffaa, 3px 5px 0 #ffe4ac; }
  h1 i { font-style:normal; color:#ffd08b; text-shadow:3px 4px #102941; }
  .lead { left:85px; top:378px; font:700 39px/51px Pixelify; text-shadow:0 2px 0 #06303c, 0 0 18px #06303c; }
  b { color:#ffd08b; }
  img { left:892px; top:263px; width:188px; }
</style>
<p class="hud" style="top:56px;width:100%;text-align:center;color:#020f1b">${p.origin}</p>
<h1>${p.name}<i>.</i></h1>
<p class="lead" style="width:680px">${p.lead.join('<br>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>
<img src="/assets/sub.webp">
<p class="hud" style="left:85px;top:556px;color:#ffd08b">amahi.dev</p>
<p class="hud" style="right:80px;top:556px;color:#a7f8dc">Depth 0 m ↓ 3,800 m</p>`;

const server = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  fetch(req) {
    const { pathname } = new URL(req.url);
    return pathname === '/' ? new Response(html, { headers: { 'Content-Type': 'text/html' } }) : new Response(Bun.file('public' + pathname));
  },
});
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(server.url.href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: process.argv[2] ?? 'public/assets/card.png' });
await browser.close();
server.stop(true);
