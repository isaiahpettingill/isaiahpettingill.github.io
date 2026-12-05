import { parse, stringify } from 'yaml';

export const collections = ['pages', 'articles', 'projects'];
export const pageSlugs = ['home', 'about', 'articles', 'projects'];
export const fields = {
  overview: 'Overview',
  github: 'GitHub',
  project: 'Project website',
  credits: 'Credits',
  license: 'License',
  huggingface: 'Hugging Face',
  kaggle: 'Kaggle',
  download: 'Download',
  itch: 'itch.io'
};
export const aboutFields = {
  photo: 'Profile picture',
  email: 'Email',
  github: 'GitHub',
  linkedin: 'LinkedIn',
  handshake: 'Handshake',
  discord: 'Discord'
};
export const linkFields = ['github', 'project', 'huggingface', 'kaggle', 'download', 'itch'];
const coverFields = { coverTitle: 'Cover title', cover: 'Cover image', coverAlt: 'Cover image alt text' };
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const reservedRoots = new Set([...pageSlugs, 'easter-eggs', 'zombo', 'images', 'media', 'api']);

export function isCustomPage(slug) {
  if (typeof slug !== 'string') return false;
  const segments = slug.split('/');
  return !reservedRoots.has(segments[0]) && segments.every((segment) => slugPattern.test(segment));
}


export function webUrl(value, local = false) {
  if (typeof value !== 'string' || /[\s\\\u0000-\u001f]/.test(value)) return '';
  if (local && /^\/(?!\/)/.test(value)) return value;
  if (!/^https?:\/\//i.test(value)) return '';
  try {
    const url = new URL(value);
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}

export function parseEntry(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) throw new Error('Content must start with YAML front matter.');
  const meta = parse(match[1]);
  if (!meta || typeof meta.title !== 'string' || !meta.title.trim()) throw new Error('A title is required.');
  const labels = { ...fields, ...aboutFields, ...coverFields };
  for (const [field, label] of Object.entries(labels)) {
    if (meta[field] != null && typeof meta[field] !== 'string') throw new Error(`${label} must be text.`);
  }
  for (const field of [...linkFields, 'photo', 'linkedin', 'handshake', 'cover']) {
    if (meta[field] && !webUrl(meta[field], true)) throw new Error(`Enter a valid URL for ${labels[field]}.`);
  }
  if (meta.email && !/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(meta.email)) throw new Error('Enter a valid email address.');
  if (meta.socials != null && (!Array.isArray(meta.socials) || meta.socials.some((social) =>
    !social || typeof social.label !== 'string' || !social.label.trim() || !webUrl(social.url)))) {
    throw new Error('Each social link requires a label and an HTTP or HTTPS URL.');
  }
  if (meta.categories != null && (!Array.isArray(meta.categories) || meta.categories.some((category) =>
    typeof category !== 'string' || !category.trim()))) {
    throw new Error('Categories must be a list of names.');
  }
  if (meta.draft != null && typeof meta.draft !== 'boolean') throw new Error('Draft must be true or false.');
  if (meta.format != null && !['markdown', 'quarto'].includes(meta.format)) throw new Error('Unknown content format.');
  return { meta, markdown: source.slice(match[0].length).replace(/^\r?\n/, '') };
}

export function serializeEntry(meta, markdown) {
  const filled = Object.fromEntries(Object.entries(meta).filter(([, value]) => value !== '' && value != null));
  const body = markdown.trimEnd();
  const source = `---\n${stringify(filled)}---\n${body ? `\n${body}\n` : ''}`;
  parseEntry(source);
  return source;
}
