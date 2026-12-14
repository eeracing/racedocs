import { getCollection } from 'astro:content';

export function getPublishedManuals() {
  return getCollection('manuals', ({ data }) => data.published);
}
