import type { APIRoute } from 'astro';
import { profile as p } from '../data/profile';

export const GET: APIRoute = () => new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${p.site}/</loc><lastmod>${p.updated}</lastmod></url></urlset>
`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
