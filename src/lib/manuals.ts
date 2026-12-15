import { createHash } from 'node:crypto';
import { getCollection } from 'astro:content';

export function getPublishedManuals() {
  return getCollection('manuals', ({ data }) => data.published);
}

export function getManualShareCode(slug: string) {
  return createHash('sha256').update(slug).digest('hex').slice(0, 8);
}
