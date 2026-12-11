import { Node } from '@tiptap/core';
import { webUrl } from '../src/lib/content/model.js';
import { twitterPost } from '../src/lib/content/twitter-post.js';
import DOMPurify from 'dompurify';

export function cleanHtml(html) {
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['iframe', 'source', 'track'],
    ADD_ATTR: ['allowfullscreen', 'controls', 'loading'],
    FORBID_TAGS: ['style', 'form', 'button', 'object', 'embed'],
    FORBID_ATTR: ['style', 'srcdoc', 'autoplay', 'autofocus'],
    ALLOW_DATA_ATTR: false
  });
}

export function twitterPostBlock(input, { allowText = false } = {}) {
  if (!allowText && !/twitter-tweet|platform\.(?:twitter|x)\.com\/widgets\.js/i.test(input)) return '';
  const doc = new DOMParser().parseFromString(cleanHtml(input), 'text/html');
  const quote = doc.querySelector('blockquote.twitter-tweet');
  for (const link of [...(quote?.querySelectorAll('a[href]') ?? [])].reverse()) {
    const post = twitterPost(link.getAttribute('href'));
    if (!post) continue;
    link.href = post.url;
    // Keep blank lines inside the Markdown HTML block.
    return quote.outerHTML.replace(/\r?\n/g, '&#10;');
  }

  const text = doc.body.textContent.trim();
  const urls = [...text.matchAll(/https?:\/\/[^\s<>"'\]\)]+/gi)].reverse();
  const match = urls.find(([href]) => twitterPost(href));
  if (!match) return '';
  const [href] = match;
  const post = twitterPost(href);
  const block = quote ?? doc.createElement('blockquote');
  block.classList.add('twitter-tweet');
  const markdownLink = [...text.matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/gi)]
    .find(([, , target]) => target === href);
  const paragraph = doc.createElement('p');
  paragraph.textContent = (markdownLink ? text.replace(markdownLink[0], '') : text.replace(href, ''))
    .replace(/^> ?/gm, '').replace(/&(?:amp;)?mdash;/gi, '—').trim();
  const link = doc.createElement('a');
  link.href = post.url;
  link.textContent = markdownLink?.[1] || 'View original post';
  block.replaceChildren(...(paragraph.textContent ? [paragraph, doc.createTextNode(' ')] : []), link);
  return block.outerHTML.replace(/\r?\n/g, '&#10;');
}

const protectedBlock = /^(?:\{\{<\s*(?:iframe|marimo|molab|video|audio)\s+[^\n]+?>\}\}[ \t]*(?:\r?\n|$)|\$\$[\s\S]+?\$\$[ \t]*(?:\r?\n|$)|(:{3,})[ \t]*\{\.callout-(?:note|tip|important|warning|caution)\}[^\n]*\r?\n[\s\S]+?^\1[ \t]*(?:\r?\n|$)|\[\^[^\]\n]+\]:[^\n]*(?:\n(?: {2,}|\t)[^\n]*)*(?:\r?\n|$))/m;
const protectedInline = /^(?:\$(?![\s$])[^$\n]+?(?<!\s)\$(?![\d$])|\[\^[^\]\n]+\])/;

function labelFor(source) {
  if (/^<blockquote\b[^>]*\btwitter-tweet\b/i.test(source)) return 'Twitter Post';
  return ({ iframe: 'Iframe', molab: 'molab notebook', marimo: 'marimo notebook', video: 'Video', audio: 'Audio' })[
    source.match(/^(?:\{\{<\s*|<)([a-z]+)/i)?.[1]
  ] || (source.startsWith('<') ? 'HTML snippet' : 'Markdown block');
}

function mediaPreview(source) {
  const shortcode = /^\{\{<\s*(audio|video)\s+["']?([^\s"'<>]+)/i.exec(source);
  let kind = shortcode?.[1];
  let url = shortcode?.[2];
  if (!kind && /^<(?:audio|video)\b/i.test(source)) {
    const media = new DOMParser().parseFromString(source, 'text/html').querySelector('audio, video');
    kind = media?.localName;
    url = media?.getAttribute('src') || media?.querySelector('source')?.getAttribute('src');
  }
  const safeUrl = webUrl(url, true);
  if (!kind || !safeUrl) return null;
  const player = document.createElement(kind);
  player.controls = true;
  player.preload = 'metadata';
  player.src = safeUrl;
  return player;
}

export const SourceBlock = Node.create({
  name: 'sourceBlock',
  group: 'block',
  atom: true,
  addAttributes() { return { source: { default: '', rendered: false } }; },
  parseHTML() {
    return [
      { tag: 'div[data-editor-source-block]', getAttrs: (element) => ({ source: element.dataset.editorSourceBlock }) },
      ...['iframe', 'audio', 'video', 'figure', 'details', 'svg'].map((tag) => ({
        tag, getAttrs: (element) => ({ source: cleanHtml(element.outerHTML) })
      }))
    ];
  },
  renderHTML({ node }) {
    const source = node.attrs.source;
    return ['div', { 'data-editor-source-block': source, class: 'rich-source-block' },
      ['strong', labelFor(source)], ['code', source.length > 220 ? source.slice(0, 220) + '…' : source]];
  },
  addNodeView() {
    return ({ node }) => {
      const source = node.attrs.source;
      const dom = document.createElement('div');
      const label = document.createElement('strong');
      const player = mediaPreview(source);
      dom.className = 'rich-source-block';
      label.textContent = labelFor(source);
      dom.append(label);
      if (player) {
        dom.append(player);
      } else {
        const sample = document.createElement('code');
        sample.textContent = source.length > 220 ? source.slice(0, 220) + '…' : source;
        dom.append(sample);
      }
      return { dom, stopEvent: (event) => Boolean(player && player.contains(event.target)) };
    };
  },
  markdownTokenizer: {
    name: 'sourceBlock',
    level: 'block',
    start: (source) => source.search(/^(?:\{\{<|\$\$|:{3,}[ \t]*\{\.callout-|\[\^[^\]\n]+\]:)/m),
    tokenize(source) {
      const match = protectedBlock.exec(source);
      if (match?.index === 0) return { type: 'sourceBlock', raw: match[0] };
    }
  },
  parseMarkdown: (token, helpers) => helpers.createNode('sourceBlock', { source: token.raw.trimEnd() }),
  renderMarkdown: (node) => node.attrs.source
});

export const SourceInline = Node.create({
  name: 'sourceInline',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() { return { source: { default: '', rendered: false } }; },
  parseHTML: () => [{ tag: 'code[data-editor-source-inline]', getAttrs: (element) => ({ source: element.dataset.editorSourceInline }) }],
  renderHTML: ({ node }) => ['code', { 'data-editor-source-inline': node.attrs.source }, node.attrs.source],
  markdownTokenizer: {
    name: 'sourceInline',
    level: 'inline',
    start: (source) => source.search(/\$|\[\^/),
    tokenize(source) {
      const match = protectedInline.exec(source);
      if (match) return { type: 'sourceInline', raw: match[0] };
    }
  },
  parseMarkdown: (token, helpers) => helpers.createNode('sourceInline', { source: token.raw }),
  renderMarkdown: (node) => node.attrs.source
});

export const RawHtml = SourceBlock.extend({
  name: 'rawHtml',
  markdownTokenName: 'html',
  markdownTokenizer: null,
  parseHTML: () => [],
  parseMarkdown: (token, helpers) => token.block
    ? helpers.createNode('rawHtml', { source: token.raw.trimEnd() })
    : null
});
