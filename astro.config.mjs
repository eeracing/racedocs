import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://racedocs.eeracing.com',
  prerenderConflictBehavior: 'error',
  output: 'static',
});
