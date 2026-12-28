// The one place for identity and page copy shared by HTML, index.md and llms.txt.
export const profile = {
  name: 'Abrar Mahi',
  role: 'Member of Technical Staff',
  org: 'Squirro',
  email: 'amahi2001@gmail.com',
  site: 'https://amahi.dev',
  github: 'https://github.com/amahi2001',
  linkedin: 'https://www.linkedin.com/in/abrarmahi/',
  lab: 'https://github.com/amahi2001/abrar-homeserver',
  ptk: 'https://github.com/amahi2001/python-token-killer',
  title: 'Abrar Mahi | Applied AI engineer, New York',
  description: 'Abrar Mahi builds AI agents and search used across finance, government, manufacturing and semiconductors: 30+ organizations and 14,000+ users. Member of Technical Staff at Squirro, New York.',
  ogDescription: 'Agents and AI search, taken from first demo to production in finance, government and manufacturing. Member of Technical Staff at Squirro, New York.',
  // `**phrase**` is a key phrase: amber on the page, bold in Markdown. Four on the whole page is enough. One sentence per line in the lead.
  lead: ['I’ve built AI for **30+ organizations** and **14,000+ users**.'],
  pitch: 'I take agents and AI search **from first demo to production** in finance, government and manufacturing. I’m a Member of Technical Staff at Squirro, and before that I worked at LlamaIndex, The New York Public Library and NASA Goddard.',
  careerIntro: 'From NASA satellite data to enterprise AI.',
  education: ['Hunter College, CUNY', 'BA in Computer Science, minor in Mathematics. Magna cum laude with departmental honors, 2023.'],
  labIntro: 'My old gaming PC, rebuilt as a server. I declare every service below in one NixOS repository, so I can rebuild the whole machine from it.',
  labLink: 'View my NixOS server configuration',
  origin: 'New York Harbor, 40.67° N 74.04° W',
  colophon: 'Built with Claude and a lot of arguing. Served from the box at the bottom of this page.',
} as const;
