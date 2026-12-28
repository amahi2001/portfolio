import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const html = readFileSync('out/index.html', 'utf8');
const md = readFileSync('out/index.md', 'utf8');
const llms = readFileSync('out/llms.txt', 'utf8');
assert.equal([...html.matchAll(/<h1\b/g)].length, 1);
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length);
for (const [, ref] of html.matchAll(/(?:href|src)="([/#][^"]*)"/g)) {
  if (ref.startsWith('#')) assert(ids.includes(ref.slice(1)), ref);
  else assert(existsSync('out' + new URL(ref, 'https://amahi.dev').pathname), ref);
}
const sheets = [...html.matchAll(/<link rel="stylesheet" href="(\/_astro\/[^"]+\.css)"/g)].map(m => m[1]);
assert.equal(sheets.length, 1, 'Expected one external stylesheet');
const css = readFileSync('out' + sheets[0], 'utf8');
for (const [, asset] of css.matchAll(/url\("?(\/assets\/[^")]+)"?\)/g)) {
  assert(existsSync('out' + asset), asset);
}
assert.doesNotMatch(css, /animation:[^;}]*--[\w-]+/, 'A scroll timeline was folded into an animation shorthand');
assert.doesNotMatch(md, /!\[.*?\]\(.*?\.webp\)/, 'Decorative scenery leaked into Markdown');
const profile = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
assert.equal(profile.mainEntity.name, 'Abrar Mahi');
const role = profile.mainEntity.jobTitle + ' at ' + profile.mainEntity.worksFor.name;
for (const source of [md, llms, html]) assert(source.includes(role), 'Current role mismatch');
for (const name of ['LlamaIndex', 'Python Token Killer', 'Graph RAG', 'Jun – Oct 2026', '14,000+', '30+ organizations', 'abrar-homeserver', 'Squirro', 'NASA Goddard', 'Hunter College', 'Nextcloud', 'Jellyfin', 'AdGuard Home', 'NixOS']) {
  assert(md.includes(name), name);
}
assert.doesNotMatch(html + md + llms, /henkel|76%/i, 'Clients go by sector, and the ptk figure is retired');
for (const fact of ['30+', '14,000+', '82%', '94%', '1,500+', '3,300', 'investment proposals']) {
  assert.equal(md.toLowerCase().split(fact).length - 1, 1, 'The page repeats ' + fact);
}
assert.doesNotMatch(html + llms, /\*\*/, 'Key-phrase markers leaked into the page');
assert(md.startsWith('# Abrar Mahi'));
assert(llms.startsWith('# Abrar Mahi\n\n> '));
assert(llms.includes('https://amahi.dev/index.md'));
assert.deepEqual(readdirSync('out').sort(), ['_astro', 'assets', 'index.html', 'index.md', 'llms.txt', 'robots.txt', 'sitemap.xml']);
assert.match(html, /<script type="module" src="\/_astro\/[^"]+\.js"><\/script>/, 'dive.js must ship as an external module');
assert.doesNotMatch(html, /<style[\s>]/, 'Inline <style> breaks the server CSP');
assert.doesNotMatch(html + md + llms, /https?:\/\/(?:[\w.-]+\.amahi\.dev|localhost|127\.0\.0\.1)\b/i);
assert.doesNotMatch(html, /\sstyle="/, 'Inline style attributes break the server CSP');
assert.doesNotMatch(html, /<script(?![^>]*(?:type="application\/ld\+json"|src=))/, 'Inline scripts break the server CSP');
assert.doesNotMatch(md, /undefined/);
for (const f of ['card.png', 'surface-dawn.webp', 'surface-day.webp', 'surface-night.webp', 'surface-night-twinkle.webp', 'statue-dusk.webp', 'statue-night.webp', 'ferry-dusk.webp', 'ferry-night.webp', 'surface-night-lit-a.webp', 'surface-night-lit-b.webp', 'surface-night-lit-c.webp', 'surface-night-lit-beacon.webp', 'ibm-plex-sans.woff2']) assert(existsSync('out/assets/' + f), f);
assert.equal([...html.matchAll(/<article id=/g)].length, 6, 'four agents, search and demos');
assert.match(css, /\.kind\b[^{]*\{[^}]*var\(--mono\)/, 'career dates need their mono style');
assert.doesNotMatch(html + md, /p\. 9|~40%/, 'row figures are a number or a word label');
console.log('Verified public files, local links, fragments, structured data and Markdown content.');
