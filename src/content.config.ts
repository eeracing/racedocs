import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

import { manualSchema, slugPattern } from './lib/manual-schema';

const manuals = defineCollection({
  loader: glob({
    base: './src/data/manuals',
    pattern: '*.{yml,yaml}',
    generateId({ entry }) {
      const id = entry.replace(/\.ya?ml$/, '');
      if (!slugPattern.test(id)) throw new Error(`手册文件名无效：${entry}`);
      return id;
    },
  }),
  schema: manualSchema,
});

export const collections = { manuals };
