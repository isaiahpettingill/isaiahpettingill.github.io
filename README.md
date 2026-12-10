# Isaiah Pettingill’s portfolio

The public site is precompiled by Vite and SvelteKit into `build/` and served by GitHub Pages. Search runs in the browser against an index generated at build time.

## Local CMS

Use Node.js 24, Git, and the GitHub CLI. Authenticate with `gh auth login` for deployment verification.

```sh
npm ci
npx playwright install chromium --only-shell
npm run cms
```

Open [the local editor](http://127.0.0.1:4174). To edit from another device on your network, open the **Network** URL printed by Vite. The CMS has no sign-in, so run it on a trusted network. **Home / landing** edits the page at `/`. Use **New page** for a custom route such as `/notes/setup/`. Use **Site navigation** to arrange header links and footer columns. Pages need a published route before linking to them from the public navigation.


Each entry has a bookmarkable CMS URL. The CMS remembers your last view and keeps unsaved edits in the current browser. Use **Reset unsaved changes** to discard the local draft for the open view.

Markdown opens in the visual editor. Switch to **Markdown + preview** to edit the source and see the site renderer. The visual editor's **Insert** menu has uploads, URLs, embeds, tables, and **Paste HTML**. Paste formatted content or literal HTML into the editor, or paste or drop image, audio, and video files to upload them. Use **Keep as an HTML block in Markdown** in the HTML dialog when you want to keep the snippet's structure.

Use a fenced `mermaid` code block to embed a diagram. The CMS Markdown preview and the static build render it as an inline SVG image, so the public site doesn't need a Mermaid script. Use `accTitle` and optionally `accDescr` for accessible labels.

```mermaid
flowchart LR
  accTitle: Publishing workflow
  Write --> Preview --> Publish
```

Click a link in the visual editor to edit its text or URL, or choose **Open link** to follow it in a new tab. Ctrl/Cmd-click opens it directly, and Ctrl/Cmd+K inserts a link or edits the one at the cursor. Site-relative URLs open on the published site.

Press **Ctrl+S** (or **Cmd+S** on macOS) to save the open entry locally from either editor.

Projects and Articles show nine published entries per page, with search and category filters. Home shows up to three of the newest published entries from each collection, ordered by publication date. In the CMS, use **Page cover** to set an optional headline, upload an image or enter its URL, and add optional alt text. The cover title changes the headline on the page without renaming it. The image appears above the page body and on article or project cards. These values are saved as `coverTitle`, `cover`, and `coverAlt` in Markdown front matter.

**Build** saves open edits and generates static HTML in a background worker. **Publish** also commits content and media changes on `main`, pushes to `origin/main`, and monitors GitHub Pages. You can keep editing and previewing during a job. Saves and uploads resume once the local build and Git steps are done. Keep the CMS server running to let the job finish. A draft is omitted from the website. Its files are visible in the GitHub repository if committed.

## Editing with a terminal or coding agent

Files in `content/pages/`, `content/articles/`, and `content/projects/` are the source of truth. Edit them directly or use the CLI. Use lowercase, hyphenated path segments. Custom pages can use nested directories under `content/pages/`. Edit `content/navigation.json` for header and footer links.

```sh
npm run content -- list
npm run content -- get pages about
npm run content -- put pages notes/setup /path/to/setup.md
npm run content -- put articles my-article /path/to/article.md
npm run content -- put projects analysis /path/to/metadata.md /path/to/report.html
npm run content -- media /path/to/diagram.png
npm run content -- render projects analysis
npm run content -- status
npm run content -- build
npm run content -- publish "Publish analysis"
```

Article and project entries share this optional metadata. Supply a title, and include any other fields you want displayed.

```yaml
---
title: Research notebook
date: 2026-12-04
categories: [Research, Notebooks]
overview: A summary of the work and its results.
github: https://github.com/OWNER/REPO
project: https://example.com/
credits: Contributor names
license: MIT
huggingface: https://huggingface.co/OWNER/MODEL
kaggle: https://www.kaggle.com/OWNER/NOTEBOOK
download: https://github.com/OWNER/REPO/releases
itch: https://OWNER.itch.io/PROJECT
---
```

The About page supports `photo`, `email`, `linkedin`, `handshake`, and `discord` (a handle or invite URL), plus a `socials` list of `label` and `url` pairs. Photo and media links can use root-relative paths such as `/media/diagram.png`.

## Markdown, Quarto, and embeds

Markdown supports GFM tables, task lists, code fences, footnotes, inline and display math, and Quarto-style callouts. For full Quarto features, render your source in Quarto first, then import the generated HTML. Set `format: quarto` in the front matter when editing by hand and put the rendered HTML beside the Markdown file with the same base name. The site extracts the document content and applies its typography and styles. Render with `embed-resources: true` to include figures, or use root-relative or hosted URLs. Script-driven Quarto widgets need a separately hosted embed.

```markdown
![Diagram](/media/diagram.png)

{{< video "/media/demo.mp4" >}}

{{< audio "/media/interview.mp3" >}}

{{< iframe "https://example.com/embed" "Interactive demo" >}}

{{< molab "https://marimo.app/github/OWNER/REPO/blob/main/notebook.py/wasm?embed=true" "Interactive notebook" >}}
```

For molab or marimo, paste the iframe snippet from Share, or use its embeddable URL with the `molab` or `marimo` shortcode. Every iframe gets a **Fullscreen** link that opens its source directly in a new tab. The embed host controls whether it can be framed. Uploaded assets go to `static/media/` and are limited to 90 MiB each. The CMS also accepts raw HTML video and audio tags for sources and captions.

## Easter egg

The footer egg opens the Godot Web export in `static/easter-eggs/`. To update
it, run `make web` in the Terminal Room project with the Emscripten SDK
activated, then copy the generated `build/web/` files into that directory.
Skip `index.icon.png` and `index.apple-touch-icon.png` and point both icon
links in the exported HTML at `../favicon.png`.
After replacing `index.html`, include `portfolio.js` immediately after
`virtualxt.js` so **Exit game** returns to the portfolio after saving. Keep the
license link to `notices.txt` and update the notices when dependencies change.
