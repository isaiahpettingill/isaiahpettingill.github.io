import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      adapter: adapter(),
      version: { pollInterval: 60_000 },
      prerender: {
        entries: ['*', '/robots.txt', '/sitemap.xml'],
        handleUnseenRoutes({ routes, message }) {
          if (routes.some((route) => !['/articles/[slug]', '/projects/[slug]', '/[...path]'].includes(route))) {
            throw new Error(message);
          }
        }
      }
    })
  ]
});
