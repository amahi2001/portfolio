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
  description: 'Abrar Mahi is an AI engineer in New York and a Member of Technical Staff at Squirro. He has put document search in front of 14,000+ people, wrote ptk (76% fewer LLM tokens), and runs a NixOS home server for coding agents.',
  ogDescription: 'Document search used by 14,000+ people, a library that cuts LLM tokens by 76%, and a home server at the bottom of the sea. A portfolio from New York.',
  // One sentence per line on the page.
  lead: ['I’m an AI engineer in New York.', '14,000+ people use the document search I deployed.'],
  intro: 'I’m a Member of Technical Staff at Squirro, building its enterprise AI platform. My search projects have served government, manufacturing and finance. I previously worked at LlamaIndex, The New York Public Library and NASA Goddard. I serve this page from an old gaming PC at home, rebuilt for AI coding agents.',
  // Each claim links down to the card that backs it.
  stats: [
    ['4', 'public case studies of systems I deployed', 'on-record'],
    ['76%', 'fewer billed tokens with my open-source library', 'ptk'],
    ['15+', 'AI pilots for banks, payment networks and chipmakers', 'graph-rag'],
  ],
  workIntro: 'Biggest catch first.',
  careerIntro: 'Four employers since 2022, from NASA satellite data to enterprise AI.',
  education: ['Hunter College, CUNY', 'BA in Computer Science, minor in Mathematics. Magna cum laude with departmental honors, 2023.'],
  labIntro: 'My old gaming PC, rebuilt as a server. I declare every service below in one NixOS repository, so I can rebuild the whole machine from it.',
  labLink: 'View my NixOS server configuration',
  contact: 'If you’re working on AI that has to be right about documents, or you run your own servers too, email me.',
  origin: 'New York Harbor, 40.67° N 74.04° W',
  colophon: 'Built with Claude and a lot of arguing. Served from the box at the bottom of this page.',
} as const;
