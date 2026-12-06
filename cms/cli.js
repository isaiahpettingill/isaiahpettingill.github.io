import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseEntry } from '../src/lib/content/model.js';
import { renderContentWithDiagrams } from '../src/lib/content/mermaid.server.js';
import { addMedia, build, listContent, publish, readEntry, saveEntry, status } from './workspace.js';

const [command, collection, slug, file, artifact] = process.argv.slice(2);
try {
  let result;
  switch (command) {
    case 'list': result = await listContent(); break;
    case 'get': result = await readEntry(collection, slug); break;
    case 'render': {
      const entry = await readEntry(collection, slug);
      if (!entry) throw new Error('Entry not found.');
      result = await renderContentWithDiagrams(entry);
      break;
    }
    case 'put': {
      const source = parseEntry(await readFile(file, 'utf8'));
      const current = await readEntry(collection, slug);
      if (artifact) source.meta.format = 'quarto';
      const quarto = artifact ? await readFile(artifact, 'utf8') : current?.quarto;
      result = await saveEntry({ ...source, collection, slug, quarto, revision: current?.revision });
      break;
    }
    case 'media': result = await addMedia(basename(collection), await readFile(collection)); break;
    case 'status': result = await status(); break;
    case 'build': result = await build(); break;
    case 'publish': result = await publish(collection, console.error); break;
    default:
      console.log('Usage: npm run content -- list | get COLLECTION SLUG | put COLLECTION SLUG FILE [QUARTO.html] | render COLLECTION SLUG | media FILE | status | build | publish [MESSAGE]');
      process.exitCode = command ? 1 : 0;
  }
  if (result !== undefined) console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
