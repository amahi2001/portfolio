import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';

const link = z.object({ href: z.url(), text: z.string() });

// Each file is an ordered list; `order` keeps the page order stable.
export const collections = {
  work: defineCollection({
    loader: file('src/data/work.yaml'),
    schema: z.object({
      order: z.number(),
      group: z.string().optional(),
      catch: z.object({ prefix: z.string().optional(), value: z.string(), label: z.string() }).optional(),
      title: z.string(),
      line: z.string().optional(),
      demos: z.array(z.object({ name: z.string(), line: z.string() })).optional(),
      link: link.optional(),
      ledger: z.array(z.object({ figure: z.string(), who: z.string(), note: z.string(), href: z.url() })).optional(),
    }),
  }),
  career: defineCollection({
    loader: file('src/data/career.yaml'),
    schema: ({ image }) => z.object({ order: z.number(), dates: z.string(), org: z.string(), logo: image(), role: z.string(), body: z.string().optional() }),
  }),
  services: defineCollection({
    loader: file('src/data/services.yaml'),
    schema: z.object({ order: z.number(), name: z.string(), body: z.string(), link: link.optional() }),
  }),
};
