import { validateNavigation } from '../src/lib/content/navigation.js';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { link, lstat, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join, basename, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';
import { collections, pageSlugs, parseEntry, serializeEntry, slugPattern, isCustomPage } from '../src/lib/content/model.js';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const mediaRoot = join(root, 'static/media');
const contentRoot = join(root, 'content');
const runFile = promisify(execFile);
const git = (...args) => run('git', ...args);
const navigationPath = join(contentRoot, 'navigation.json');
const managed = ['content', 'static/media'];

export const mediaTypes = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac',
  '.vtt': 'text/vtt'
};
const artifactLimit = 90 * 1024 * 1024;

export async function run(command, ...args) {
  try {
    const { stdout, stderr } = await runFile(command, args, { cwd: root, maxBuffer: 4 * 1024 * 1024 });
    return (stdout + stderr).trim();
  } catch (error) {
    throw new Error(((error.stdout || '') + (error.stderr || '')).trim() || error.message);
  }
}

function paths(collection, slug) {
  const valid = collection === 'pages'
    ? pageSlugs.includes(slug) || isCustomPage(slug)
    : typeof slug === 'string' && slugPattern.test(slug);
  if (!collections.includes(collection) || !valid) throw new Error('Invalid or reserved route. Use lowercase, hyphenated path segments.');
  const stem = join(contentRoot, collection, slug);
  return { markdownPath: stem + '.md', htmlPath: stem + '.html' };
}

async function readOptional(path) {
  try {
    if (!(await lstat(path)).isFile()) throw new Error('Content and media must be regular files.');
    return await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function readEntry(collection, slug) {
  const { markdownPath, htmlPath } = paths(collection, slug);
  const source = await readOptional(markdownPath);
  if (source === null) return null;
  const entry = parseEntry(source);
  const quarto = entry.meta.format === 'quarto' ? await readOptional(htmlPath) || '' : '';
  const revision = createHash('sha256').update(JSON.stringify([source, quarto])).digest('hex');
  return { collection, slug, ...entry, quarto, revision };
}

export async function listContent({ includeRevision = true } = {}) {
  const entries = await Promise.all(collections.map(async (collection) => {
    const files = await readdir(join(contentRoot, collection), { recursive: collection === 'pages', withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    return Promise.all(files.filter((file) => file.isFile() && file.name.endsWith('.md')).map(async (file) => {
      const directory = join(contentRoot, collection);
      const relativePath = join(file.parentPath, file.name).slice(directory.length + 1);
      const slug = relativePath.slice(0, -3).split(sep).join('/');
      if (!includeRevision) {
        const source = await readOptional(paths(collection, slug).markdownPath);
        return source === null ? null : { collection, slug, meta: parseEntry(source).meta };
      }
      const { meta, revision } = await readEntry(collection, slug);
      return { collection, slug, meta, revision };
    }));
  }));
  return entries.flat().filter(Boolean);
}

let busy = false;
export function lockWorkspace() {
  if (busy) throw new Error('Another CMS operation is running. Try again in a moment.');
  busy = true;
  return () => { busy = false; };
}

export async function withWorkspace(task) {
  const release = lockWorkspace();
  try { return await task(); } finally { release(); }
}

async function replaceFile(path, data, { exclusive = false } = {}) {
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, data, { flag: 'wx' });
    if (exclusive) await link(temporary, path);
    else await rename(temporary, path);
  } finally {
    await unlink(temporary).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  }
}

export async function saveEntry({ collection, slug, meta, markdown, quarto = '', revision = null, moveTo }) {
  const original = paths(collection, slug);
  if (moveTo && (!['articles', 'projects'].includes(collection) || moveTo !== (collection === 'articles' ? 'projects' : 'articles'))) {
    throw new Error('Entries can only move between Articles and Projects.');
  }
  const before = await readEntry(collection, slug);
  if ((before?.revision ?? null) !== revision) throw new Error('This entry changed on disk. Reopen it before saving.');
  if (moveTo && !before) throw new Error('Save the entry before moving it.');
  if (collection === 'pages' && pageSlugs.includes(slug) && meta.draft) throw new Error('Site pages cannot be drafts.');
  if (meta.format === 'quarto' && !/<(?:html|body|main)(?:\s|>)/i.test(quarto)) throw new Error('Choose a rendered Quarto HTML document.');

  if (collection !== 'pages' && !meta.draft && !meta.date && (!before || before.meta.draft)) {
    meta = { ...meta, date: new Date().toISOString().slice(0, 10) };
  }
  const source = serializeEntry(moveTo ? { ...meta, movedFrom: collection } : meta, markdown);
  if (moveTo) {
    const destination = paths(moveTo, slug);
    const html = meta.format === 'quarto' ? quarto : null;
    await moveEntry(original, destination, source, html, moveTo, slug);
  } else {
    await mkdir(dirname(original.markdownPath), { recursive: true });
    if (meta.format === 'quarto') await replaceFile(original.htmlPath, quarto);
    await replaceFile(original.markdownPath, source);
    if (meta.format !== 'quarto') await unlink(original.htmlPath).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  }
  return readEntry(moveTo || collection, slug);
}

async function exists(path) {
  return lstat(path).then(() => true, (error) => {
    if (error.code !== 'ENOENT') throw error;
    return false;
  });
}

async function moveEntry(original, destination, source, html, collection, slug) {
  if (await exists(destination.markdownPath) || await exists(destination.htmlPath)) {
    throw new Error(`An entry or Quarto file already exists at /${collection}/${slug}/.`);
  }
  await mkdir(dirname(destination.markdownPath), { recursive: true });
  const backups = [];
  const written = [];
  try {
    for (const path of [original.markdownPath, original.htmlPath]) {
      if (path === original.htmlPath && !await exists(path)) continue;
      const backup = path + '.' + randomUUID() + '.tmp';
      await rename(path, backup);
      backups.push([path, backup]);
    }
    if (html !== null) {
      await replaceFile(destination.htmlPath, html, { exclusive: true });
      written.push(destination.htmlPath);
    }
    await replaceFile(destination.markdownPath, source, { exclusive: true });
    written.push(destination.markdownPath);
  } catch (error) {
    await Promise.all([
      ...written.map((path) => unlink(path)),
      ...backups.map(([path, backup]) => rename(backup, path))
    ]);
    throw error;
  }
  await Promise.all(backups.map(([, backup]) => unlink(backup)));
}

export async function addMedia(name, bytes) {
  if (typeof name !== 'string') throw new Error('A filename is required.');
  const extension = extname(name).toLowerCase();
  if (!Object.hasOwn(mediaTypes, extension)) throw new Error('Unsupported image, audio, video, or caption format.');
  if (!bytes.length || bytes.length > artifactLimit) throw new Error('Choose a nonempty file of at most 90 MiB.');
  const stem = basename(name, extname(name)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'media';
  const filename = `${stem}-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}${extension}`;
  await mkdir(mediaRoot, { recursive: true });
  await replaceFile(join(mediaRoot, filename), bytes);
  return { url: '/media/' + filename, type: mediaTypes[extension] };
}

export async function status() {
  return { branch: await git('branch', '--show-current'), changes: await git('status', '--short', '--untracked-files=all') };
}

export async function build(progress = () => {}) {
  progress('Building the static site…');
  const deadline = Date.now() + 120_000;
  let waiting = false;
  while (true) {
    try {
      return await run('npm', 'run', 'build');
    } catch (error) {
      if (!/Found another Vite build process for this project \(PID \d+\)/.test(error.message)) throw error;
      if (Date.now() >= deadline) throw new Error('Timed out waiting for the other Vite build. ' + error.message);
      if (!waiting) {
        progress('Waiting for another Vite build to finish…');
        waiting = true;
      }
      await setTimeout(2000);
    }
  }
}

export async function publish(message = 'Publish site content', progress = () => {}, onPushed = () => {}) {
  if ((await status()).branch !== 'main') throw new Error('Publish from the main branch.');
  if (await git('diff', '--cached', '--name-only')) throw new Error('The Git index has staged changes. Commit or unstage them before publishing.');
  await build(progress);
  const changed = await git('status', '--porcelain', '--untracked-files=all', '--', ...managed);
  if (changed) {
    const paths = managed.filter((path) => changed.split('\n').some((line) => line.includes(path + '/')));
    await git('add', '-A', '--', ...paths);
    try {
      await git('commit', '-m', message.trim() || 'Publish site content');
    } catch (error) {
      await git('reset', '-q', 'HEAD', '--', ...paths);
      throw error;
    }
  }
  const commit = await git('rev-parse', 'HEAD');
  progress(`Pushing ${commit.slice(0, 7)} and checking GitHub Pages…`);
  await git('push', 'origin', 'main');
  onPushed();
  for (let attempt = 0; attempt < 15; attempt++) {
    const runs = JSON.parse(await run('gh', 'run', 'list', '--workflow', 'pages.yml', '--branch', 'main',
      '--commit', commit, '--limit', '1', '--json', 'databaseId,url'));
    if (runs.length) {
      await run('gh', 'run', 'watch', String(runs[0].databaseId), '--exit-status', '--interval', '5');
      return { commit, workflow: runs[0].url };
    }
    await setTimeout(3000);
  }
  throw new Error(`Pushed ${commit.slice(0, 7)}, but GitHub Pages did not report a run for it yet.`);
}

export async function readNavigation() {
  const source = await readFile(navigationPath, 'utf8');
  return {
    navigation: validateNavigation(JSON.parse(source)),
    revision: createHash('sha256').update(source).digest('hex')
  };
}

export async function saveNavigation({ navigation, revision }) {
  if ((await readNavigation()).revision !== revision) throw new Error('Navigation changed on disk. Reload the CMS before saving.');
  const validated = validateNavigation(navigation);
  await replaceFile(navigationPath, JSON.stringify(validated, null, 2) + '\n');
  return readNavigation();
}
