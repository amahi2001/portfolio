import type { APIRoute } from 'astro';
import { profile as p } from '../data/profile';

export const GET: APIRoute = () => new Response(`# ${p.name}

> ${p.name} is a New York-based ${p.role} at ${p.org}. He has built AI for 30+ organizations and 14,000+ users across finance, government, manufacturing and semiconductors: agents that draft investment proposals, match service emails to the right contract and answer questions from service manuals. He also runs a NixOS home lab where coding agents work in their own dev boxes.

## Portfolio

- [Portfolio in Markdown](${p.site}/index.md): Shipped agents, search deployments with public case studies, demos, career history (Squirro, LlamaIndex, The New York Public Library, NASA Goddard), education, a public tour of the home lab, and professional contact links.
- [Home lab configuration](${p.lab}): The public NixOS flake behind the server that hosts this site.
- [Python Token Killer](${p.ptk}): Dependency-free Python library that compresses objects before they reach a language model.
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
