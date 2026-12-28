import type { APIRoute } from 'astro';
import { profile as p, updatedText } from '../data/profile';
import { headline, loadContent, plain } from '../lib/content';

// The same content as the page, for readers that prefer text (and agents).
export const GET: APIRoute = async () => {
  const { work, career, services } = await loadContent();
  const md = [
    `# ${p.name}`, p.lead.join(' '), p.pitch, `Updated ${updatedText}. Web version: ${p.site}/`,
    '## Selected work',
    ...work.map(({ data: w }) => [
      w.group && `### ${w.group}`,
      w.group !== w.title && `#### ${headline(w)}`,
      w.line,
      w.demos?.map(d => `- ${d.name}: ${d.line}`).join('\n'),
      w.ledger?.map(r => `- [${r.figure} ${r.who}](${r.href}): ${r.note}`).join('\n'),
      w.link && `[${w.link.text}](${w.link.href})`,
    ].filter(Boolean).join('\n\n')),
    '## Career', p.careerIntro,
    ...career.map(({ data: j }) => [`### ${j.org}, ${j.role} (${j.dates})`, j.body].filter(Boolean).join('\n\n')),
    `**${p.education[0]}**. ${p.education[1]}`,
    `## ${p.labTitle}`, p.labIntro,
    `[${p.labLink}](${p.lab})`,
    ...services.map(({ data: s }) => [`### ${s.name}`, s.body, s.link && `[${s.link.text}](${s.link.href})`].filter(Boolean).join('\n\n')),
    '## Contact',
    `- Email: [${p.email}](mailto:${p.email})\n- [LinkedIn](${p.linkedin})\n- [GitHub](${p.github})\n- [llms.txt](${p.site}/llms.txt)`,
  ].join('\n\n') + '\n';
  return new Response(plain(md), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
