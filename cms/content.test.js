import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEntry, serializeEntry } from '../src/lib/content/model.js';
import { renderContent } from '../src/lib/content/render.js';

test('round trips optional CMS metadata and validates links', () => {
  const meta = {
    title: 'Research notebook', categories: ['AI', 'Data'], draft: false,
    github: 'https://github.com/example/notebook', discord: 'hello',
    socials: [{ label: 'Blog', url: 'https://example.com/' }]
  };
  assert.deepEqual(parseEntry(serializeEntry(meta, '## Introduction')).meta, meta);
  assert.throws(() => serializeEntry({ title: 'Demo', github: 'javascript:invalid' }, ''), /valid URL/);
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
