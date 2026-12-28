import { getCollection, type CollectionEntry } from 'astro:content';

const ordered = async <C extends 'work' | 'career' | 'services'>(name: C) =>
  (await getCollection(name)).sort((a, b) => a.data.order - b.data.order);

export const loadContent = async () => {
  const [work, career, services] = await Promise.all([ordered('work'), ordered('career'), ordered('services')]);
  return { work, career, services };
};

// "Service email for a retirement provider: up to 82% less time per case", so the figure never appears without its subject.
export const headline = ({ title, catch: c }: CollectionEntry<'work'>['data']) =>
  c ? `${title}: ${[c.prefix, c.value, c.label].filter(Boolean).join(' ')}` : title;

// A static build saves only the body of a text file, and nginx sends it without a charset, so browsers garble curly
// quotes and dashes. Text files use plain ones; scripts/check.mjs fails on any other non-ASCII character.
export const plain = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/–/g, '-');
