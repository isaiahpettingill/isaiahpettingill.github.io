import { createRequire } from 'node:module';
import { load } from 'cheerio';
import { chromium } from 'playwright';
import { renderContent } from './render.js';

const bundle = createRequire(import.meta.url).resolve('mermaid/dist/mermaid.min.js');
const cache = new Map();
const cacheLimit = 64;

export async function renderContentWithDiagrams(entry) {
  const html = renderContent(entry);
  if (entry.quarto || !html.includes('language-mermaid')) return html;

  const $ = load(html, {}, false);
  const blocks = $('pre > code.language-mermaid').toArray();
  const sources = [...new Set(blocks.map((node) => $(node).text().trim()))];
  const diagrams = new Map();
  for (const source of sources) {
    if (cache.has(source)) diagrams.set(source, cache.get(source));
  }
  const missing = sources.filter((source) => !diagrams.has(source));
  if (missing.length) {
    const browser = await chromium.launch().catch((error) => {
      if (error.message.includes("Executable doesn't exist")) {
        throw new Error('Install the Mermaid renderer with npx playwright install chromium --only-shell.', { cause: error });
      }
      throw error;
    });
    try {
      const page = await browser.newPage({ serviceWorkers: 'block' });
      await page.route('**/*', (route) => route.abort());
      await page.addScriptTag({ path: bundle });
      for (const source of missing) {
        try {
          const result = await renderDiagram(page, source);
          diagrams.set(source, result);
          if (cache.size >= cacheLimit) cache.delete(cache.keys().next().value);
          cache.set(source, result);
        } catch (error) {
          throw new Error(`Mermaid in ${entry.meta?.title || 'Markdown preview'} (diagram ${sources.indexOf(source) + 1}): ${error.message.replace(/^page.evaluate: /, '')}`, { cause: error });
        }
      }
    } finally {
      await browser.close();
    }
  }

  for (const block of blocks) {
    const { svg, alt, width, height } = diagrams.get($(block).text().trim());
    const src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
    const image = $('<img>').attr({ src, alt, width, height, loading: 'lazy', decoding: 'async' });
    $(block).parent().replaceWith($('<figure class="mermaid-diagram"></figure>').append(image));
  }
  return $.html();
}

function renderDiagram(page, source) {
  return page.evaluate(async (source) => {
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      htmlLabels: false,
      deterministicIds: true,
      deterministicIDSeed: 'portfolio',
      secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'maxEdges', 'suppressErrorRendering',
        'htmlLabels', 'theme', 'themeVariables', 'themeCSS', 'fontFamily'],
      theme: 'base',
      fontFamily: 'system-ui, sans-serif',
      themeVariables: {
        background: '#ffffff',
        primaryColor: '#eef4f5',
        primaryTextColor: '#18252b',
        primaryBorderColor: '#276778',
        lineColor: '#526773',
        secondaryColor: '#e3eff2',
        tertiaryColor: '#f3f5f7',
        edgeLabelBackground: '#ffffff'
      }
    });
    const { svg } = await window.mermaid.render('portfolio-diagram', source);
    const image = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    if (image.localName !== 'svg') throw new Error('The diagram did not produce a valid SVG.');
    const [, , width, height] = (image.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    if (!(width > 0 && height > 0)) throw new Error('The diagram has no usable dimensions.');
    const size = { width: Math.ceil(width), height: Math.ceil(height) };
    image.setAttribute('width', size.width);
    image.setAttribute('height', size.height);
    image.style.removeProperty('max-width');
    const alt = ['title', 'desc'].map((tag) => image.querySelector(tag)?.textContent.trim()).filter(Boolean).join('. ') || 'Mermaid diagram';
    return { svg: new XMLSerializer().serializeToString(image), alt, ...size };
  }, source);
}
