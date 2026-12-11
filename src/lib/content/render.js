import { load } from 'cheerio';
import { Marked } from 'marked';
import markedFootnote from 'marked-footnote';
import sanitize from 'sanitize-html';
import katex from 'katex';
import hljs from 'highlight.js';
import { webUrl } from './model.js';
import { twitterPost } from './twitter-post.js';

function mathExtension(name, level, pattern) {
  return {
    name, level,
    start: (source) => level === 'block' ? source.search(/^\$\$/m) : source.indexOf('$'),
    tokenizer(source) {
      const match = pattern.exec(source);
      if (match) return { type: name, raw: match[0], text: match[1] };
    },
    renderer(token) {
      return katex.renderToString(token.text.trim(), {
        displayMode: level === 'block', throwOnError: false, output: 'htmlAndMathml'
      });
    }
  };
}

const markdown = new Marked({
  extensions: [
    mathExtension('mathBlock', 'block', /^\$\$\s*([\s\S]+?)\s*\$\$(?:\n|$)/),
    mathExtension('mathInline', 'inline', /^\$(?![\s$])([^$\n]+?)(?<!\s)\$(?![\d$])/)
  ]
});

markdown.use(markedFootnote());

const quartoCallout = /^(:{3,})[ 	]*\{\.callout-(note|tip|important|warning|caution)\}[^\S\n]*\n([\s\S]+?)^\1[ 	]*(?:\n|$)/m;
markdown.use({
  extensions: [{
    name: 'callout', level: 'block',
    start: (source) => source.indexOf(':::'),
    tokenizer(source) {
      const match = quartoCallout.exec(source);
      if (match?.index === 0) {
        return { type: 'callout', raw: match[0], kind: match[2], tokens: this.lexer.blockTokens(match[3]) };
      }
    },
    renderer({ kind, tokens }) {
      const label = kind[0].toUpperCase() + kind.slice(1);
      return `<aside class="callout"><strong>${label}</strong>${this.parser.parse(tokens)}</aside>\n`;
    }
  }]
});

const markdownEmbed = /^\{\{<\s*(iframe|marimo|molab|video|audio)\s+("[^"\n]+"|'[^'\n]+'|[^\s>]+)(?:\s+"([^"\n]+)")?\s*>\}\}/;
markdown.use({
  extensions: [{
    name: 'media', level: 'block',
    start: (source) => source.indexOf('{{<'),
    tokenizer(source) {
      const match = markdownEmbed.exec(source);
      if (match) return { type: 'media', raw: match[0], kind: match[1], url: match[2].replace(/^['"]|['"]$/g, ''), title: match[3] };
    },
    renderer({ kind, url, title }) {
      const $ = load('', {}, false);
      const tag = ['video', 'audio'].includes(kind) ? kind : 'iframe';
      const media = $(`<${tag}></${tag}>`).attr('src', url);
      if (tag === 'iframe') media.attr('title', title || (kind === 'iframe' ? 'Embedded content' : 'Interactive notebook'));
      return $.html(media);
    }
  }]
});

const autoLanguages = [
  'bash', 'c', 'cpp', 'css', 'go', 'java', 'javascript', 'json', 'julia', 'python', 'r',
  'ruby', 'rust', 'sql', 'typescript', 'xml', 'yaml'
];

const mathTags = 'math semantics annotation mrow mi mn mo mtext mspace msup msub msubsup mfrac msqrt mroot mtable mtr mtd mover munder munderover mpadded mphantom menclose'.split(' ');
const importedFontClass = /(?:^|:)!?font-(?:sans|serif|mono|monospace|heading|body|\[(?:family-name:)?[^\]]+\])!?$/;

export function renderContent({ markdown: source = '', quarto = '' }) {
  const $ = load(quarto || markdown.parse(source));
  const article = quarto
    ? $('#quarto-document-content, main.content, main').first()
    : $('body');
  const root = article.length ? article : $('body');
  root.find('script, style, link, nav, #title-block-header, .quarto-title-block, .code-copy-button, .anchorjs-link').remove();
  if (quarto) {
    root.find('[class]').each((_, node) => {
      const el = $(node);
      const classes = el.attr('class').split(/\s+/).filter((name) => name && !importedFontClass.test(name));
      if (classes.length) el.attr('class', classes.join(' '));
      else el.removeAttr('class');
    });
  }
  root.find('pre > code').each((_, node) => {
    const code = $(node);
    const language = (code.attr('class') || '').match(/(?:^|\s)language-([\w+-]+)/)?.[1];
    if (code.children().length) return;
    const text = code.text();
    if (!text.trim()) return;
    if (language && hljs.getLanguage(language)) {
      code.addClass('hljs').html(hljs.highlight(text, { language }).value);
    } else if (!quarto && !language && text.length <= 10_000) {
      const result = hljs.highlightAuto(text, autoLanguages);
      if (result.relevance > 0) code.addClass('hljs').html(result.value);
    }
  });
  root.find('iframe').each((_, node) => {
    const frame = $(node);
    const src = webUrl(frame.attr('src'), true);
    if (!src) return frame.remove();
    const host = src.startsWith('/') ? '' : new URL(src).hostname;
    const local = !host || ['127.0.0.1', 'localhost', 'isaiahpettingill.github.io'].includes(host);
    frame.replaceWith($('<figure class="content-embed"></figure>')
      .append($('<a class="embed-fullscreen" target="_blank" rel="noopener noreferrer">Fullscreen ↗</a>').attr('href', src))
      .append($('<iframe loading="lazy" allowfullscreen></iframe>').attr({
        src,
        title: frame.attr('title') || 'Embedded content',
        sandbox: local ? 'allow-scripts allow-forms allow-downloads' : 'allow-scripts allow-same-origin allow-forms allow-downloads',
        height: /^\d{2,4}$/.test(frame.attr('height') || '') ? frame.attr('height') : '480'
      })));
  });
  root.find('blockquote.twitter-tweet').each((_, node) => {
    const quote = $(node);
    const post = quote.find('a[href]').toArray().reverse()
      .map((link) => twitterPost($(link).attr('href'))).find(Boolean);
    if (!post) return;
    const widgetUrl = new URL('https://platform.twitter.com/embed/Tweet.html');
    widgetUrl.search = new URLSearchParams({ id: post.id, dnt: 'true' }).toString();
    const fallback = $('<details class="twitter-post-fallback"><summary>Post text</summary></details>').append(quote.clone());
    quote.replaceWith($('<figure class="twitter-post"></figure>')
      .append($('<iframe loading="lazy" height="560" title="Twitter Post"></iframe>').attr({
        src: widgetUrl.href,
        sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'
      }))
      .append(fallback)
      .append($('<figcaption><a>View on X ↗</a></figcaption>').find('a').attr('href', post.url).end()));
  });
  root.find('video, audio').attr({ controls: '', preload: 'metadata' }).removeAttr('autoplay');
  root.find('table').wrap('<div class="table-scroll"></div>');
  root.find('img').attr('loading', 'lazy');

  return sanitize(root.html() || '', {
    allowedTags: [...sanitize.defaults.allowedTags, 'aside', 'section', 'img', 'figure', 'figcaption', 'details', 'summary', 'kbd', 'mark', 'sup', 'sub', 'del', 'audio', 'video', 'source', 'track', 'iframe', 'input', 'svg', 'path', ...mathTags],
    allowedAttributes: {
      '*': ['id', 'class', 'title', 'aria-*', 'role'],
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'loading'],
      video: ['src', 'poster', 'controls', 'preload', 'width', 'height'],
      audio: ['src', 'controls', 'preload'],
      source: ['src', 'type'],
      track: ['src', 'kind', 'srclang', 'label', 'default'],
      iframe: ['src', 'height', 'loading', 'sandbox', 'allowfullscreen'],
      details: ['open'],
      input: ['type', 'checked', 'disabled'],
      span: ['style'],
      li: ['value'],
      ol: ['start'],
      math: ['xmlns', 'display'],
      annotation: ['encoding'],
      svg: ['xmlns', 'width', 'height', 'viewBox', 'preserveAspectRatio'],
      path: ['d', 'fill']
    },
    allowedStyles: {
      span: Object.fromEntries(['height', 'width', 'top', 'left', 'margin-left', 'margin-right', 'vertical-align', 'min-width', 'border-bottom-width', 'font-size'].map((key) => [key, [/^-?(?:\d*\.)?\d+(?:em|ex|px|%)?$/]]))
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'], source: ['http', 'https', 'data'], audio: ['http', 'https', 'data'], video: ['http', 'https', 'data'] },
    allowProtocolRelative: false,
    parser: { lowerCaseAttributeNames: false },
    transformTags: {
      input: (tagName, attributes) => ({ tagName, attribs: { type: 'checkbox', disabled: '', ...(Object.hasOwn(attributes, 'checked') ? { checked: '' } : {}) } }),
      img: (tagName, attribs) => {
        if (/^data:/i.test(attribs.src || '') && !/^data:image\/(?:png|jpeg|webp|gif|avif|svg\+xml)[;,]/i.test(attribs.src)) delete attribs.src;
        return { tagName, attribs };
      }
    }
  });
}
