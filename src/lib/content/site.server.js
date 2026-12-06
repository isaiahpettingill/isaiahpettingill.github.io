import { error, redirect } from '@sveltejs/kit';
import MiniSearch from 'minisearch';
import { load } from 'cheerio';
import { searchOptions } from './search.js';
import { parseEntry } from './model.js';
import { renderContent } from './render.js';
import { renderContentWithDiagrams } from './mermaid.server.js';

const documents = import.meta.glob('/content/*/**/*.md', { eager: true, query: '?raw', import: 'default' });
const quartoFiles = import.meta.glob('/content/*/**/*.html', { eager: true, query: '?raw', import: 'default' });

function readSource(collection, slug, { includeDraft = false } = {}) {
  const base = `/content/${collection}/${slug}`;
  const source = documents[`${base}.md`];
  if (!source) return null;
  const entry = parseEntry(source);
  if (entry.meta.draft && !includeDraft) return null;
  const quarto = entry.meta.format === 'quarto' ? quartoFiles[`${base}.html`] : '';
  if (entry.meta.format === 'quarto' && !quarto) throw new Error(`Missing Quarto HTML for ${collection}/${slug}.`);
  return { ...entry, quarto };
}

export async function getEntry(collection, slug, options) {
  const source = readSource(collection, slug, options);
  if (!source) return null;
  return { slug, meta: source.meta, html: await renderContentWithDiagrams(source) };
}

export function listEntries(collection) {
  const prefix = `/content/${collection}/`;
  return Object.entries(documents).flatMap(([file, source]) => {
    if (!file.startsWith(prefix)) return [];
    const { meta } = parseEntry(source);
    return meta.draft ? [] : [{ slug: file.slice(prefix.length, -3), meta }];
  }).sort((a, b) => String(b.meta.date || '').localeCompare(String(a.meta.date || '')) || a.meta.title.localeCompare(b.meta.title));
}

const otherCollection = (collection) => collection === 'articles' ? 'projects' : 'articles';

export function listEntryRoutes(collection) {
  const slugs = new Set(listEntries(collection).map(({ slug }) => slug));
  for (const { slug, meta } of listEntries(otherCollection(collection))) {
    if (meta.movedFrom === collection) slugs.add(slug);
  }
  return [...slugs].map((slug) => ({ slug }));
}

export async function loadEntryRoute(collection, slug) {
  const entry = await getEntry(collection, slug);
  if (entry) return { entry };
  const destination = otherCollection(collection);
  if (listEntries(destination).some((item) => item.slug === slug && item.meta.movedFrom === collection)) {
    redirect(308, `/${destination}/${slug}/`);
  }
  error(404, 'Content not found');
}

export function getCollection(collection) {
  const entries = listEntries(collection);
  const index = new MiniSearch(searchOptions);
  index.addAll(entries.map(({ slug, meta }) => ({
    slug,
    title: meta.title,
    coverTitle: meta.coverTitle || '',
    overview: meta.overview || '',
    categories: (meta.categories || []).join(' '),
    body: searchText(renderContent(readSource(collection, slug)))
  })));
  return { entries, searchIndex: JSON.stringify(index) };
}

function searchText(html) {
  const $ = load(html);
  $('a.embed-fullscreen, pre:has(> code.language-mermaid)').remove();
  $('address, aside, blockquote, dd, div, dt, figcaption, h1, h2, h3, h4, h5, h6, li, p, pre, th, td').append(' ');
  return $('body').text().replace(/\s+/g, ' ').trim();
}
