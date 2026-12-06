import { createReadStream } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { hostname } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { renderContentWithDiagrams } from '../src/lib/content/mermaid.server.js';
import { addMedia, listContent, mediaRoot, mediaTypes, readEntry, readNavigation, saveEntry, saveNavigation, status, withWorkspace } from './workspace.js';

import { createJobs } from './jobs.js';

const cmsHostname = hostname().toLowerCase();

async function readBody(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error('The upload exceeded the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function cmsApi() {
  return {
    name: 'local-content-api',
    configureServer(server) {
      const jobs = createJobs();
      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url, 'http://127.0.0.1');
        if (request.method === 'GET' && /^\/media\/[a-z0-9-]+\.[a-z0-9]+$/.test(url.pathname)) {
          const filename = url.pathname.split('/').at(-1);
          const type = mediaTypes[extname(filename)];
          const path = join(mediaRoot, filename);
          const stat = await lstat(path).catch(() => null);
          if (!type || !stat?.isFile()) return next();
          response.setHeader('Content-Type', type);
          response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
          response.setHeader('X-Content-Type-Options', 'nosniff');
          createReadStream(path).pipe(response);
          return;
        }
        if (!url.pathname.startsWith('/api/')) return next();
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        const { host, origin } = request.headers;
        const { localAddress, localPort } = request.socket;
        const address = localAddress?.includes(':') ? `[${localAddress}]` : localAddress;
        const validHost = host === `${address}:${localPort}` || host === `${cmsHostname}:${localPort}`
          || (['127.0.0.1', '::1'].includes(localAddress) && host === `localhost:${localPort}`);
        if (!validHost || request.headers['x-local-cms'] !== '1' || (origin && origin !== `http://${host}`)) {
          response.statusCode = 403;
          response.end(JSON.stringify({ error: 'Open the CMS using localhost, the CMS machine hostname, or its network IP address.' }));
          return;
        }
        const body = async () => JSON.parse(await readBody(request, 255 * 1024 * 1024));
        try {
          let result;
          switch (`${request.method} ${url.pathname}`) {
            case 'GET /api/entries': result = await listContent(); break;
            case 'GET /api/entry': result = await readEntry(url.searchParams.get('collection'), url.searchParams.get('slug')); break;
            case 'GET /api/status': result = await status(); break;
            case 'POST /api/preview': result = { html: await renderContentWithDiagrams(await body()) }; break;
            case 'POST /api/save': result = await withWorkspace(async () => saveEntry(await body())); break;
            case 'POST /api/media': result = await withWorkspace(async () => addMedia(url.searchParams.get('name'), await readBody(request, 90 * 1024 * 1024))); break;
            case 'GET /api/navigation': result = await readNavigation(); break;
            case 'POST /api/navigation': result = await withWorkspace(async () => saveNavigation(await body())); break;
            case 'GET /api/job': result = jobs.current(); break;
            case 'POST /api/build':
              result = jobs.start('build');
              response.statusCode = 202;
              break;
            case 'POST /api/publish': {
              const { message } = await body();
              result = jobs.start('publish', message);
              response.statusCode = 202;
              break;
            }
            default: response.statusCode = 404; result = { error: 'Unknown CMS endpoint.' };
          }
          response.end(JSON.stringify(result));
        } catch (error) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: error.message }));
        }
      });
    }
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: '../static',
  plugins: [tailwind(), svelte({ configFile: false }), cmsApi()],
  server: { host: '0.0.0.0', port: 4174, strictPort: true, cors: false, allowedHosts: [cmsHostname] }
});
