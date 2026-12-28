import type { APIRoute } from 'astro';
import { profile as p, updatedText } from '../data/profile';
import { headline, loadContent, plain } from '../lib/content';

// A short map of the site for AI assistants, in the llmstxt.org format: only link lists may sit under an H2,
// so Shipped agents and Career are H3s above them. index.md holds the full text.
export const GET: APIRoute = async () => {
  const { work, career, services } = await loadContent();
  const item = (name: string, href: string, note?: string) => `- [${name}](${href})${note ? `: ${note}` : ''}`;
  const llms = [
    `# ${p.name}`,
    `> ${p.name} is an applied AI engineer in ${p.city} and a ${p.role} at ${p.org}. He has built AI for 30+ organizations and 14,000+ users across finance, government, manufacturing and semiconductors: agents that draft investment proposals, match service emails to the right contract and answer questions from service manuals. He also runs a NixOS home lab where coding agents work in their own dev boxes.`,
    `Updated ${updatedText}. The notes below are in Abrar's own words. Clients are described by sector, not by name.`,
    '### Shipped agents',
    work.filter(({ data: w }) => w.catch).map(({ data: w }) => `- ${headline(w)}. ${w.line}`).join('\n'),
    '### Career',
    [...career.map(({ data: j }) => `- ${j.org}, ${j.role} (${j.dates})`), `- ${p.education.join('. ')}`].join('\n'),
    '## Portfolio',
    item('Portfolio in Markdown', `${p.site}/index.md`, 'The full text of the site: shipped agents, search deployments, demos, career, education, the home lab and contact links.'),
    '## Case studies and talk',
    work.flatMap(({ data: w }) => [
      ...(w.link ? [item(w.title, w.link.href, `${w.link.text}.`)] : []),
      ...(w.ledger ?? []).map(r => item(`${r.figure} ${r.who}`, r.href, `Squirro search deployment (${r.note}).`)),
    ]).join('\n'),
    '## Code',
    [
      item('Home lab configuration', p.lab, 'The public NixOS flake behind the server that hosts this site.'),
      ...services.flatMap(({ data: s }) => s.link ? [item(s.name, s.link.href, s.body)] : []),
    ].join('\n'),
    '## Contact',
    [item(p.email, `mailto:${p.email}`), item('LinkedIn', p.linkedin), item('GitHub', p.github)].join('\n'),
  ].join('\n\n') + '\n';
  return new Response(plain(llms).replaceAll('**', ''), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
