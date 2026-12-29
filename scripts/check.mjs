import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync('out/index.html', 'utf8');
const md = readFileSync('out/index.md', 'utf8');
const llms = readFileSync('out/llms.txt', 'utf8');
const sitemap = readFileSync('out/sitemap.xml', 'utf8');
assert.equal([...html.matchAll(/<h1\b/g)].length, 1);
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length);
const trackers = html.match(/<script [^>]*data-website-id="[^"]*"[^>]*>/g) ?? [];
assert.equal(trackers.length, 1);
assert.match(trackers[0], /\sdefer\b/);
assert.match(trackers[0], /src="\/stats\/script\.js"/);
assert.match(trackers[0], /data-domains="amahi\.dev"/);
for (const flag of ['performance', 'do-not-track', 'exclude-search', 'exclude-hash']) assert(trackers[0].includes(`data-${flag}="true"`));
assert.match(html, /<script defer src="\/replay\.js"><\/script>/);
const replay = readFileSync('out/replay.js', 'utf8');
function recorder({ href = 'https://amahi.dev/', navigator = {}, cache = 'accepted' } = {}) {
  const scripts = [];
  runInNewContext(replay, {
    location: { href }, navigator,
    window: {
      addEventListener: (event, fn) => { if (event === 'load') fn(); },
      umami: { getSession: () => ({ website: 'test-site', cache }) },
    },
    setTimeout: fn => fn(),
    document: { createElement: () => ({ dataset: {} }), head: { append: el => scripts.push(el) } },
  });
  return scripts;
}
const [script] = recorder();
assert.equal(script.src, '/stats/recorder.js');
assert.equal(script.dataset.websiteId, 'test-site');
for (const opts of [
  { navigator: { doNotTrack: '1' } }, { navigator: { globalPrivacyControl: true } }, { cache: null },
  { href: 'https://amahi.dev/?private' }, { href: 'https://amahi.dev/#private' }, { href: 'http://localhost/' },
]) assert.equal(recorder(opts).length, 0, 'Replay must stay off for ' + JSON.stringify(opts));
const links = html.match(/<a [^>]+>/g);
for (const name of ['View work', 'View career', 'View lab', 'View contact', 'Email click', 'LinkedIn click', 'GitHub click', 'Project click']) {
  assert(links.some(link => link.includes(`data-umami-event="${name}"`)), name);
}
for (const link of links.filter(link => link.includes('data-umami-event="Project click"'))) {
  assert.match(link, /data-umami-event-project="[^"]+"/);
}
assert.doesNotMatch(html, /data-umami-event-\w+="[^"]*(?:@|https?:|mailto:)/, 'Keep addresses out of event properties');
for (const [, ref] of html.matchAll(/(?:href|src)="([/#][^"]*)"/g)) {
  if (ref === '/stats/script.js') continue; // Served by nginx from Umami.
  if (ref.startsWith('#')) assert(ids.includes(ref.slice(1)), ref);
  else assert(existsSync('out' + new URL(ref, 'https://amahi.dev').pathname), ref);
}
const sheets = [...html.matchAll(/<link rel="stylesheet" href="(\/_astro\/[^"]+\.css)"/g)].map(m => m[1]);
assert.equal(sheets.length, 1, 'Expected one external stylesheet');
const css = readFileSync('out' + sheets[0], 'utf8');
for (const [, asset] of css.matchAll(/url\("?(\/[^")]+)"?\)/g)) {
  assert(existsSync('out' + asset), asset);
}
assert.doesNotMatch(css, /\((?:width|height)\s*[<>]|@media[^{]*\bnot\b/, 'iOS 15 ignores range and not() queries and would get the wrong layout');
assert.doesNotMatch(css, /animation:[^;}]*(?:(?<!var\()--[\w-]|scroll\(|view\()/, 'A scroll timeline was folded into an animation shorthand');
assert.doesNotMatch(md, /!\[.*?\]\(.*?\.webp\)/, 'Decorative scenery leaked into Markdown');
const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
const profile = graph.find(n => n['@type'] === 'ProfilePage');
assert.equal(profile.isPartOf['@id'], graph.find(n => n['@type'] === 'WebSite')['@id']);
assert.equal(profile.mainEntity.name, 'Abrar Mahi');
const role = profile.mainEntity.jobTitle + ' at ' + profile.mainEntity.worksFor.name;
for (const source of [md, llms, html]) assert(source.includes(role), 'Current role mismatch');
const [, org, job] = md.match(/^## Career$[^]*?^### (.+?), (.+?) \(/m);
assert.equal(`${job} at ${org}`, role, 'The newest Career entry is not the current role');
for (const [, figure] of html.match(/<p class="lead">.*?<\/p>/s)[0].matchAll(/<mark>([\d,]+\+)/g)) for (const source of [llms, html.match(/<meta name="description"[^>]*>/)[0]]) assert(source.includes(figure), 'Figures differ from the lead: ' + figure);
// Structured data may only state what a visitor can read on the page.
const text = html.slice(html.indexOf('<body')).replace(/<[^>]+>/g, ' ');
const words = new Set(text.toLowerCase().match(/[a-z]+/g));
const person = profile.mainEntity;
for (const fact of [person.name, person.jobTitle, person.worksFor.name, person.alumniOf.name, person.address.addressLocality, person.email.replace('mailto:', '')]) assert(text.includes(fact), 'Not visible on the page: ' + fact);
for (const topic of person.knowsAbout) assert(topic.toLowerCase().split(' ').every(w => words.has(w)), 'Topic not on the page: ' + topic);
for (const source of [text, md, llms]) assert(source.includes('applied AI engineer in New York'), 'The opening description is missing');
for (const same of person.sameAs) assert(links.some(link => link.includes(`href="${same}"`)), same);
const head = name => html.match(name)[1];
assert(head(/<title>([^<]*)/).length <= 60, 'Title is too long for search results');
assert(head(/<meta name="description" content="([^"]*)/).length <= 160, 'Description is too long for search results');
assert.equal(head(/<meta property="og:site_name" content="([^"]*)/), graph.find(n => n['@type'] === 'WebSite').name, 'Site name mismatch');
assert.doesNotMatch(html, /noindex|nosnippet/, 'The page is hidden from search');
// One hand-set date, everywhere.
const updated = head(/<time datetime="(\d{4}-\d\d-\d\d)"/);
const updatedText = head(/<time[^>]*>([^<]*)/);
assert(profile.dateModified.startsWith(updated + 'T'), 'Structured data date mismatch');
assert(sitemap.includes(`<lastmod>${updated}</lastmod>`), 'Sitemap date mismatch');
for (const source of [md, llms]) assert(source.includes(`Updated ${updatedText}.`), 'Text date mismatch');
// The server sends text files without a charset, so anything beyond ASCII shows up garbled.
for (const [name, source] of Object.entries({ md, llms, sitemap })) assert.equal(source.match(/[^\x00-\x7F]/)?.[0], undefined, 'Non-ASCII character in ' + name);
// Every agent keeps its figure next to its name in both text files.
for (const [, title] of html.matchAll(/<h4>([^<]*)/g)) for (const source of [md, llms]) assert.match(source, new RegExp(title + ': .*\\d'), title);
// llms.txt lists every outside link on the page, plus index.md, and only link lists sit under an H2.
const hrefs = (s, re) => [...new Set([...s.matchAll(re)].map(m => m[1]))].sort();
assert.deepEqual(hrefs(llms, /\]\(([^)]+)\)/g).filter(h => h !== 'https://amahi.dev/index.md'), hrefs(html, /<a [^>]*href="((?:https?:|mailto:)[^"]+)"/g), 'llms.txt links differ from the page');
for (const section of llms.split(/^## .*$/m).slice(1)) assert(section.trim().split('\n').every(l => /^- \[[^\]]+\]\([^)]+\)(: .+)?$/.test(l)), 'Only links may sit under an H2 in llms.txt');
assert.doesNotMatch(llms, /undefined/);
for (const dates of ['Nov 2025 – Nov 2026', 'May 2024 – Nov 2025']) {
  assert(text.includes(dates), dates);
  for (const source of [md, llms]) assert(source.includes(dates.replace('–', '-')), dates);
}
for (const name of ['LlamaIndex', 'Python Token Killer', 'Graph RAG', '14,000+', '30+ organizations', 'abrar-homeserver', 'Squirro', 'NASA Goddard', 'Hunter College', 'Nextcloud', 'Jellyfin', 'AdGuard Home', 'NixOS']) {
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
assert.deepEqual(readdirSync('out').sort(), ['_astro', 'assets', 'index.html', 'index.md', 'llms.txt', 'replay.js', 'robots.txt', 'sitemap.xml']);
assert.match(html, /<script type="module" src="\/_astro\/[^"]+\.js"><\/script>/, 'dive.ts must ship as an external module');
assert.doesNotMatch(html, /<style[\s>]/, 'Inline <style> breaks the server CSP');
assert.doesNotMatch(html + md + llms, /https?:\/\/(?:[\w.-]+\.amahi\.dev|localhost|127\.0\.0\.1)\b/i);
assert.doesNotMatch(html, /\sstyle="/, 'Inline style attributes break the server CSP');
assert.doesNotMatch(html, /<script(?![^>]*(?:type="application\/ld\+json"|src="\/(?!\/)))/, 'Inline scripts and other origins break the server CSP');
assert.doesNotMatch(html, /<[^>]+\son\w+=/, 'Inline event handlers break the server CSP');
assert.doesNotMatch(md, /undefined/);
// sky.ts starts the ferry by the clock, so it has to know how long a round trip takes.
assert.equal(2 * css.match(/crossing (\d+)s/)[1], +readFileSync('src/scripts/sky.ts', 'utf8').match(/1000 % (\d+)/)[1], 'The ferry would jump on reload');
// Hashed files are cached for a year; the share card keeps its name because other sites link to it.
assert(existsSync('out/assets/card.png'), 'card.png');
assert.deepEqual(readdirSync('out/assets').sort(), ['card.png', 'licenses', 'mark.svg'], 'New art belongs in src/assets, where the build hashes it');
// The fonts carry only the characters scripts/fonts.py kept. System fonts draw the arrows, blocks and rules.
const drawn = new Set(readFileSync('art/fonts/kept.txt', 'utf8') + '\u2060↗─❚▶');
for (const c of new Set(html.slice(html.indexOf('<body')))) assert(/[\x00-\x7F]/.test(c) || drawn.has(c), `No font has ${c}: add it to scripts/fonts.py`);
assert.equal([...html.matchAll(/<article id=/g)].length, 6, 'four agents, search and demos');
assert.match(css, /\.kind\b[^{]*\{[^}]*var\(--mono\)/, 'career dates need their mono style');
assert.doesNotMatch(html + md, /p\. 9|~40%/, 'row figures are a number or a word label');
console.log('Verified public files, local links, fragments, structured data and Markdown content.');
