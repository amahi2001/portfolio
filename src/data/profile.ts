// The one place for identity and page copy shared by HTML, index.md and llms.txt.
export const profile = {
  name: 'Abrar Mahi',
  role: 'Member of Technical Staff',
  org: 'Squirro',
  city: 'New York',
  school: 'Hunter College',
  // Topics for search engines. Each word must appear on the page.
  topics: ['Applied AI', 'Generative AI', 'AI agents', 'AI search', 'Document extraction', 'Graph RAG', 'MCP', 'NixOS'],
  // Change this by hand when the content changes, not on every release. It dates the page, index.md, llms.txt, the sitemap and the structured data.
  updated: '2026-12-28',
  email: 'amahi2001@gmail.com',
  site: 'https://amahi.dev',
  github: 'https://github.com/amahi2001',
  linkedin: 'https://www.linkedin.com/in/abrarmahi/',
  lab: 'https://github.com/amahi2001/abrar-homeserver',
  title: 'Abrar Mahi | Applied AI engineer, New York',
  // 160 characters at most, or search results cut it off.
  description: 'Abrar Mahi is an applied AI engineer in New York who has built agents and search for 30+ organizations and 14,000+ users. Member of Technical Staff at Squirro.',
  ogDescription: 'Agents and AI search, taken from first demo to production in finance, government and manufacturing. Member of Technical Staff at Squirro, New York.',
  // `**phrase**` is a key phrase: amber on the page, bold in Markdown. Four on the whole page is enough. One sentence per line in the lead.
  lead: ['I’ve built AI for **30+ organizations** and **14,000+ users**.'],
  pitch: 'I’m an applied AI engineer in New York. I take agents and AI search **from first demo to production** in finance, government and manufacturing. I’m a Member of Technical Staff at Squirro, and before that I worked at LlamaIndex, The New York Public Library and NASA Goddard.',
  careerIntro: 'From NASA satellite data to enterprise AI.',
  education: ['Hunter College, CUNY', 'BA in Computer Science, minor in Mathematics. Magna cum laude with departmental honors, 2023.'],
  labTitle: 'Deepsea Lab',
  labIntro: 'My old gaming PC, rebuilt as a server. I declare every service below in one NixOS repository, so I can rebuild the whole machine from it.',
  labLink: 'View my NixOS server configuration',
  origin: 'New York Harbor, 40.67° N 74.04° W',
  colophon: 'Built with Claude and a lot of arguing. Served from the box at the bottom of this page.',
} as const;

export const updatedText = new Date(profile.updated).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
