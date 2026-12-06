import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from 'cheerio';
import { renderContentWithDiagrams } from '../src/lib/content/mermaid.server.js';

test('renders Mermaid fences as accessible inline SVG images without changing ordinary code', async () => {
  const markdown = [
    'Before', '', '```mermaid', 'flowchart LR', 'accTitle: Publishing workflow',
    'A[Write] --> B[Publish]', '```', '', '```js', 'const x = 1;', '```', '', 'After'
  ].join('\n');
  const $ = load(await renderContentWithDiagrams({ markdown }));
  const image = $('p + figure.mermaid-diagram > img');
  const data = image.attr('src');
  assert.match(data, /^data:image\/svg\+xml;base64,/);
  assert.equal(image.attr('alt'), 'Publishing workflow');
  assert.ok(Number(image.attr('width')) > 0 && Number(image.attr('height')) > 0);
  const svg = Buffer.from(data.split(',')[1], 'base64').toString('utf8');
  assert.match(svg, /<svg\b/);
  assert.match(svg, /<text\b/);
  assert.match(svg, /Write/);
  assert.match(svg, /Publish/);
  assert.equal($('code.language-mermaid, script').length, 0);
  assert.match($('code.language-js').text(), /const x = 1/);
});

test('identifies the entry when a Mermaid diagram cannot render', async () => {
  await assert.rejects(renderContentWithDiagrams({
    meta: { title: 'Example post' },
    markdown: '```mermaid\nnot a diagram\n```'
  }), /Mermaid in Example post \(diagram 1\)/);
});
