import assert from 'node:assert/strict';
import test from 'node:test';
import { getSchema } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { editorLinkHref, linkAt, linkVisitUrl } from './editor-links.js';

test('visual editor links resolve relative to the published entry', () => {
  const path = '/projects/example/';
  assert.equal(editorLinkHref('/zombo/'), '/zombo/');
  assert.equal(linkVisitUrl('/zombo/', path), 'https://isaiahpettingill.github.io/zombo/');
  assert.equal(linkVisitUrl('../other/', path), 'https://isaiahpettingill.github.io/projects/other/');
  assert.equal(linkVisitUrl('#details', path), 'https://isaiahpettingill.github.io/projects/example/#details');
  assert.equal(linkVisitUrl('https://example.org', path), 'https://example.org/');
  assert.equal(linkVisitUrl('mailto:name@example.org', path), 'mailto:name@example.org');
  for (const invalid of ['javascript:alert(1)', 'data:text/html,test', '//example.org', 'https://user@example.org', 'a b']) {
    assert.equal(linkVisitUrl(invalid, path), '');
  }
});

test('a link range spans inline formatting without including an adjacent link', () => {
  const schema = getSchema([StarterKit]);
  const first = schema.marks.link.create({ href: '/zombo/' });
  const second = schema.marks.link.create({ href: '/about/' });
  const doc = schema.node('doc', null, [schema.node('paragraph', null, [
    schema.text('Go ', [first]), schema.text('here', [first, schema.marks.bold.create()]),
    schema.text('About', [second]), schema.text(' now')
  ])]);
  assert.deepEqual(linkAt(doc, schema.marks.link, 4), { from: 1, to: 8, attrs: first.attrs, title: 'Go here' });
  assert.deepEqual(linkAt(doc, schema.marks.link, 8, 8, '/about/'), { from: 8, to: 13, attrs: second.attrs, title: 'About' });
  assert.equal(linkAt(doc, schema.marks.link, 4, 10), null);
});
