import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCustomPage, parseEntry, serializeEntry } from '../src/lib/content/model.js';
import { renderContent } from '../src/lib/content/render.js';
import { validateNavigation } from '../src/lib/content/navigation.js';
import { load } from 'cheerio';

test('embeds an X post from copied HTML and keeps the original text as a fallback', () => {
  const quote = '<blockquote class="twitter-tweet"><p>First paragraph.&#10;&#10;Second paragraph.</p><a href="https://x.com/example/status/123?ref_src=test">Date</a></blockquote>';
  const $ = load(renderContent({ markdown: quote + '\n<script src="https://platform.x.com/widgets.js"></script>' }));
  const frame = $('.twitter-post iframe');
  const widget = new URL(frame.attr('src'));
  assert.equal(widget.origin, 'https://platform.twitter.com');
  assert.equal(widget.searchParams.get('id'), '123');
  assert.equal(frame.attr('loading'), 'lazy');
  assert.equal($('.twitter-post-fallback blockquote p').text(), 'First paragraph.\n\nSecond paragraph.');
  assert.equal($('.twitter-post figcaption a').attr('href'), 'https://x.com/example/status/123');
  assert.equal($('script').length, 0);
  assert.doesNotMatch(renderContent({ markdown: quote.replace('x.com', 'x.com.example.net') }), /<iframe/);
});

test('round trips optional CMS metadata and validates links', () => {
  const meta = {
    title: 'Research notebook', categories: ['AI', 'Data'], draft: false,
    github: 'https://github.com/example/notebook', discord: 'hello',
    socials: [{ label: 'Blog', url: 'https://example.com/' }]
  };
  assert.deepEqual(parseEntry(serializeEntry(meta, '## Introduction')).meta, meta);
  assert.throws(() => serializeEntry({ title: 'Demo', github: 'javascript:invalid' }, ''), /valid URL/);
});

test('round trips the cover title, image, and alt text', () => {
  for (const cover of ['/media/chart.webp', 'https://example.com/cover.jpg']) {
    const meta = { title: 'Demo', coverTitle: 'Chart demo', cover, coverAlt: 'A chart with two series' };
    assert.deepEqual(parseEntry(serializeEntry(meta, '')).meta, meta);
  }
  for (const cover of ['//example.org/cover.png', 'javascript:invalid', 'data:image/png;base64,abc']) {
    assert.throws(() => serializeEntry({ title: 'Demo', cover }, ''), /valid URL for Cover image/);
  }
  assert.throws(() => serializeEntry({ title: 'Demo', coverAlt: 42 }, ''), /Cover image alt text must be text/);
  assert.throws(() => serializeEntry({ title: 'Demo', coverTitle: 42 }, ''), /Cover title must be text/);
});

test('renders GFM, Quarto callouts, media, math, and footnotes', () => {
  const html = renderContent({ markdown: [
    '| A | B |', '| - | - |', '| x | y |', '',
    '::: {.callout-tip}', 'Read **this**.', ':::', '',
    'Value $x^2$.[^1]', '', '[^1]: A note.', '',
    '{{< audio "/media/demo.mp3" >}}', '',
    '{{< molab "https://molab.marimo.io/notebooks/demo" "Notebook" >}}'
  ].join('\n') });
  assert.match(html, /<table>/);
  assert.match(html, /class="callout"/);
  assert.match(html, /<strong>this<\/strong>/);
  assert.match(html, /class="katex"/);
  assert.match(html, /A note/);
  assert.match(html, /<audio .*controls/);
  assert.match(html, /Fullscreen/);
  assert.match(html, /title="Notebook"/);
});

test('imports Quarto body and keeps active content out of the page shell', () => {
  const html = renderContent({ quarto: `<html><head><style>body{display:none}</style></head>
    <body><nav>Navigation</nav><main id="quarto-document-content">
    <header id="title-block-header">Repeated title</header><p onclick="alert(1)">Analysis</p>
    <script>alert(1)</script><iframe src="javascript:alert(1)"></iframe>
    <iframe src="/notebook/" title="Local notebook"></iframe>
    </main></body></html>` });
  assert.match(html, /<p>Analysis<\/p>/);
  assert.match(html, /target="_blank"[^>]+href="\/notebook\/"/);
  assert.doesNotMatch(html, /Navigation|Repeated title|script>|onclick|javascript:|allow-same-origin/);
});

test('keeps Quarto syntax tokens and line anchors without importing its colors', () => {
  const html = renderContent({ quarto: `<main id="quarto-document-content">
    <style>code span.ot { color: red; }</style>
    <div class="sourceCode"><pre class="sourceCode r"><code class="sourceCode r"><span id="cb1-1"><a href="#cb1-1" aria-hidden="true"></a>x <span class="ot" style="color: red">&lt;-</span> <span class="fu">print</span>(<span class="st">&quot;hello&quot;</span>)</span></code></pre></div>
    <div class="cell-output"><pre><code>[1] &quot;hello&quot;</code></pre></div>
    </main>` });
  assert.match(html, /<span id="cb1-1"><a href="#cb1-1" aria-hidden="true"><\/a>/);
  assert.match(html, /<span class="ot">&lt;-<\/span> <span class="fu">print<\/span>/);
  assert.match(html, /<pre><code>\[1\] "hello"<\/code><\/pre>/);
  assert.doesNotMatch(html, /style|hljs/);
});

test('Quarto prose uses site typography instead of imported font overrides', () => {
  const html = renderContent({ quarto: `<main>
    <section class="level1 font-sans"><p class="font-monospace sm:font-mono font-bold">
    Text <span class="font-[Arial]" style="font-family: Arial">with a span</span> and <code>code</code>.</p></section>
    </main>` });
  assert.match(html, /<section class="level1"><p class="font-bold">/);
  assert.match(html, /<span>with a span<\/span> and <code>code<\/code>/);
  assert.doesNotMatch(html, /font-(?:sans|mono|\[)|font-family/);
});

test('custom pages can use nested routes and skip reserved or unsafe paths', () => {
  assert.equal(isCustomPage('docs/getting-started'), true);
  for (const route of ['about', 'projects/demo', 'zombo', 'docs/../about', '/docs', 'docs//start']) {
    assert.equal(isCustomPage(route), false, route);
  }
});

test('navigation preserves sorted links and accepts footer contact links', () => {
  const navigation = {
    header: [{ label: 'Docs', href: '/docs/setup/' }, { label: 'GitHub', href: 'https://github.com/', icon: 'github' }],
    footer: [{ title: 'Contact', links: [{ label: 'Email', href: 'mailto:hello@example.com' }] }]
  };
  assert.deepEqual(validateNavigation(navigation), navigation);
  assert.throws(() => validateNavigation({ ...navigation, header: [{ label: 'Unsafe', href: '//example.com' }] }), /valid site path/);
});

test('highlights Markdown fences and preserves explicit plain text', () => {
  const sample = ['def greet():', '    return "<hello>"', '    # comment'];
  const html = (language) => renderContent({ markdown: ['```' + language, ...sample, '```'].join('\n') });
  assert.match(html('py'), /class="hljs-keyword">def/);
  assert.match(html('py'), /class="hljs-string">"&lt;hello&gt;"/);
  assert.match(html(''), /class="hljs-comment"/);
  assert.doesNotMatch(html('plaintext'), /<span/);
  assert.doesNotMatch(html('unknown-language'), /<span/);
});
