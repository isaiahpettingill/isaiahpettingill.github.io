<script>
  import { onMount, tick } from 'svelte';
  import {
    AudioLines, Bold, CodeXml, FileCode, Heading2, Heading3, Image as ImageIcon, Italic,
    ExternalLink, Link2, List, ListChecks, ListOrdered, Notebook, PanelTop, Plus, Quote, Redo2, Strikethrough,
    Table2, Undo2, Upload, Video
  } from '@lucide/svelte';
  import { Editor } from '@tiptap/core';
  import { StarterKit } from '@tiptap/starter-kit';
  import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
  import { common, createLowlight } from 'lowlight';
  import r from 'highlight.js/lib/languages/r';
  import julia from 'highlight.js/lib/languages/julia';
  import { Markdown } from '@tiptap/markdown';
  import { Paragraph } from '@tiptap/extension-paragraph';
  import { Image } from '@tiptap/extension-image';
  import { TableKit } from '@tiptap/extension-table';
  import { TaskItem, TaskList } from '@tiptap/extension-list';
  import { webUrl } from '../src/lib/content/model.js';
  import { editorLinkHref, linkAt, linkVisitUrl } from './editor-links.js';
  import { cleanHtml, twitterPostBlock, RawHtml, SourceBlock, SourceInline } from './rich-markdown.js';

  let { initialMarkdown, onChange, onFiles, disabled, writesLocked, pagePath, reading = false } = $props();
  let host = $state();
  let editor = $state.raw();
  let toolbarVersion = $state(0);
  let codeLanguage = $derived.by(() => {
    toolbarVersion;
    return editor?.getAttributes('codeBlock').language ?? '';
  });
  let menu = $state();
  let urlInput = $state();
  let panel = $state('');
  let url = $state('');
  let title = $state('');
  let html = $state('');
  let keepHtml = $state(false);
  let error = $state('');
  let editingLink = $state.raw(null);
  let visitHref = $derived(panel === 'link' ? linkVisitUrl(url, pagePath) : '');
  let loaded;

  const InlineImageParagraph = Paragraph.extend({
    parseMarkdown(token, helpers) {
      // StarterKit unwraps a standalone image for block-image schemas.
      if (token.tokens?.length === 1 && token.tokens[0].type === 'image') {
        return helpers.createNode('paragraph', undefined, helpers.parseInline(token.tokens));
      }
      return this.parent(token, helpers);
    }
  });

  const lowlight = createLowlight({ ...common, r, julia });
  const codeLanguages = [...lowlight.listLanguages(), 'mermaid'].sort();

  const formats = [
    ['Bold', Bold, 'bold', (chain) => chain.toggleBold()],
    ['Italic', Italic, 'italic', (chain) => chain.toggleItalic()],
    ['Strike', Strikethrough, 'strike', (chain) => chain.toggleStrike()],
    ['Heading 2', Heading2, 'heading', (chain) => chain.toggleHeading({ level: 2 }), { level: 2 }],
    ['Heading 3', Heading3, 'heading', (chain) => chain.toggleHeading({ level: 3 }), { level: 3 }],
    ['Bullets', List, 'bulletList', (chain) => chain.toggleBulletList()],
    ['Numbered', ListOrdered, 'orderedList', (chain) => chain.toggleOrderedList()],
    ['Checklist', ListChecks, 'taskList', (chain) => chain.toggleTaskList()],
    ['Quote', Quote, 'blockquote', (chain) => chain.toggleBlockquote()],
    ['Code block', CodeXml, 'codeBlock', (chain) => chain.toggleCodeBlock()]
  ];

  function makeEditor(source) {
    return new Editor({
      element: host,
      extensions: [
        StarterKit.configure({ codeBlock: false, paragraph: false, link: { openOnClick: false }, underline: false }),
        Markdown,
        InlineImageParagraph,
        CodeBlockLowlight.configure({ lowlight }),
        Image.configure({ inline: true, allowBase64: true }),
        TableKit,
        TaskList,
        TaskItem.configure({ nested: true }),
        SourceBlock,
        SourceInline,
        RawHtml
      ],
      content: source,
      contentType: 'markdown',
      editable: !disabled,
      editorProps: {
        attributes: { 'aria-label': 'Visual editor', role: 'textbox', 'aria-multiline': 'true' },
        transformPastedHTML: cleanHtml,
        handleClick(view, _pos, event) {
          const anchor = event.target.closest?.('a[href]');
          if (!anchor || !view.dom.contains(anchor) || event.button !== 0) return false;
          const href = anchor.getAttribute('href');
          const { doc, schema } = view.state;
          const link = linkAt(doc, schema.marks.link, view.posAtDOM(anchor, 0), undefined, href);
          if (!link) return false;
          event.preventDefault();
          if (event.ctrlKey || event.metaKey) {
            const destination = linkVisitUrl(href, pagePath);
            if (destination) window.open(destination, '_blank', 'noopener,noreferrer');
          } else if (!disabled) {
            choose('link', link);
          }
          return true;
        },
        handleKeyDown(_view, event) {
          if (!disabled && (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            choose('link');
            return true;
          }
          return false;
        },
        handlePaste(_view, event) {
          const clipboard = event.clipboardData;
          if (!clipboard || disabled) return false;
          const files = Array.from(clipboard.files);
          if (files.length) {
            onFiles(files);
            return true;
          }
          const markup = clipboard.getData('text/html');
          const text = clipboard.getData('text/plain').trim();
          const tweet = twitterPostBlock(text) || twitterPostBlock(markup);
          if (tweet) {
            insertSource(tweet);
            return true;
          }
          if (!markup) {
            if (/^<(?:[a-z][\w-]*[\s/>]|!--)/i.test(text) && /[<>]$/.test(text)) {
              editor.commands.insertContent(cleanHtml(text), { contentType: 'html' });
              return true;
            }
          }
          return false;
        },
        handleDrop(view, event) {
          const files = Array.from(event.dataTransfer?.files || []);
          if (!files.length || disabled) return false;
          const position = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (position) editor.commands.setTextSelection(position.pos);
          onFiles(files);
          return true;
        }
      },
      onUpdate({ editor }) {
        loaded = editor.getMarkdown();
        onChange(loaded);
      },
      onTransaction() { toolbarVersion += 1; }
    });
  }

  export function load(source, reset = false) {
    if (!editor || (!reset && loaded === source)) return;
    loaded = source;
    editor.destroy();
    editor = makeEditor(source);
    panel = '';
    editingLink = null;
  }

  export function insertMedia({ type, url }, name) {
    if (type.startsWith('image/')) {
      editor.commands.setImage({ src: url, alt: name });
    } else if (type.startsWith('video/') || type.startsWith('audio/')) {
      const kind = type.split('/')[0];
      insertSource('{{< ' + kind + ' "' + url + '" >}}');
    } else {
      editor.commands.insertContent({
        type: 'text', text: name || 'Captions', marks: [{ type: 'link', attrs: { href: url } }]
      });
    }
  }

  function insertSource(source) {
    editor.commands.insertContent([
      { type: 'sourceBlock', attrs: { source } },
      { type: 'paragraph' }
    ]);
  }

  async function choose(kind, clickedLink) {
    editingLink = null;
    if (kind === 'link' && editor) {
      const { doc, schema, selection } = editor.state;
      const link = clickedLink ?? linkAt(doc, schema.marks.link, selection.from, selection.to);
      if (link) {
        editingLink = { ...link, doc };
        editor.commands.setTextSelection({ from: link.from, to: link.to });
      }
    }
    panel = kind;
    url = editingLink?.attrs.href ?? (kind === 'molab' ? 'https://marimo.app/github/OWNER/REPO/blob/main/notebook.py/wasm?embed=true' : '');
    title = editingLink?.title ?? '';
    html = '';
    keepHtml = false;
    error = '';
    if (menu) menu.open = false;
    if (kind === 'link') {
      await tick();
      urlInput?.focus();
    }
  }

  function closePanel() {
    panel = '';
    editingLink = null;
    editor.commands.focus();
  }

  function editLink(href) {
    const { doc } = editor.state;
    const { from, to, attrs, title: originalTitle } = editingLink;
    if (doc !== editingLink.doc) {
      error = 'The document changed. Reopen the link to edit it.';
      return false;
    }
    const label = title.trim();
    if (label && title !== originalTitle) {
      const marks = (doc.resolve(from).nodeAfter?.marks || []).filter((mark) => mark.type.name !== 'link');
      editor.commands.insertContentAt({ from, to }, {
        type: 'text', text: label,
        marks: [...marks.map((mark) => mark.toJSON()), { type: 'link', attrs: { ...attrs, href } }]
      });
    } else {
      editor.chain().setTextSelection({ from, to }).setLink({ ...attrs, href }).run();
    }
    return true;
  }

  function add() {
    if (panel === 'tweet') {
      const tweet = twitterPostBlock(html, { allowText: true });
      if (!tweet) { error = 'Paste an X or Twitter post URL or embed.'; return; }
      insertSource(tweet);
    } else if (panel === 'html') {
      const cleaned = cleanHtml(html).trim();
      if (!cleaned) { error = 'Enter an HTML snippet with content.'; return; }
      if (keepHtml) insertSource(cleaned);
      else editor.commands.insertContent(cleaned, { contentType: 'html' });
    } else {
      const href = panel === 'link' ? editorLinkHref(url) : webUrl(url.trim(), true);
      if (!href) {
        error = panel === 'link' ? 'Enter an HTTP(S) URL, a site path, or a mailto link.' : 'Enter an HTTP(S) URL or a site path.';
        return;
      }
      if (panel === 'image') {
        editor.commands.setImage({ src: href, alt: title });
      } else if (panel === 'link') {
        if (editingLink) {
          if (!editLink(href)) return;
        } else if (title || editor.state.selection.empty) {
          editor.commands.insertContent({
            type: 'text', text: title || href, marks: [{ type: 'link', attrs: { href } }]
          });
        } else editor.commands.setLink({ href });
      } else {
        const label = title.trim().replace(/["\r\n]/g, ' ');
        insertSource('{{< ' + panel + ' "' + href + '"' + (label ? ' "' + label + '"' : '') + ' >}}');
      }
    }
    closePanel();
  }

  function selectFiles(event) {
    const files = Array.from(event.currentTarget.files);
    event.currentTarget.value = '';
    menu.open = false;
    if (files.length) onFiles(files);
  }

  function active(mark, attrs) {
    return toolbarVersion >= 0 && Boolean(editor?.isActive(mark, attrs));
  }

  onMount(() => {
    loaded = initialMarkdown;
    editor = makeEditor(loaded);
    return () => editor?.destroy();
  });

  $effect(() => {
    editor?.setEditable(!disabled, false);
  });
</script>

<section class="rich-editor" aria-label="Visual Markdown editor">
  <div class="rich-toolbar toolbar" aria-label="Formatting and inserts">
    {#each formats as [label, Icon, mark, change, attrs]}
      <button type="button" class="rich-tool" aria-label={label} title={label} aria-pressed={active(mark, attrs)} onclick={() => change(editor.chain().focus()).run()}><Icon size={18} aria-hidden="true" /></button>
    {/each}
    <button type="button" class="rich-tool" aria-label="Undo" title="Undo" onclick={() => editor.chain().focus().undo().run()}><Undo2 size={18} aria-hidden="true" /></button>
    <button type="button" class="rich-tool" aria-label="Redo" title="Redo" onclick={() => editor.chain().focus().redo().run()}><Redo2 size={18} aria-hidden="true" /></button>
    <button type="button" class="rich-tool" aria-label={active('link') ? 'Edit link' : 'Insert link'} title="Insert or edit link" aria-keyshortcuts="Control+K Meta+K" onclick={() => choose('link')}><Link2 size={18} aria-hidden="true" /></button>
    <details class="rich-inserts" bind:this={menu}>
      <summary class="rich-tool" aria-label="Insert" title="Insert"><Plus size={18} aria-hidden="true" /></summary>
      <div class="rich-insert-items">
        <label class="file-button"><Upload size={16} aria-hidden="true" /> Upload media<input type="file" multiple accept="image/*,video/*,audio/*,.vtt" disabled={writesLocked} onchange={selectFiles} /></label>
        <button type="button" onclick={() => choose('image')}><ImageIcon size={16} aria-hidden="true" /> Image URL</button>
        <button type="button" onclick={() => choose('video')}><Video size={16} aria-hidden="true" /> Video URL</button>
        <button type="button" onclick={() => choose('audio')}><AudioLines size={16} aria-hidden="true" /> Audio URL</button>
        <button type="button" onclick={() => choose('link')}><Link2 size={16} aria-hidden="true" /> Link</button>
        <button type="button" onclick={() => choose('iframe')}><PanelTop size={16} aria-hidden="true" /> Iframe</button>
        <button type="button" onclick={() => choose('molab')}><Notebook size={16} aria-hidden="true" /> molab / marimo</button>
        <button type="button" onclick={() => choose('html')}><FileCode size={16} aria-hidden="true" /> Paste HTML</button>
        <button type="button" onclick={() => choose('tweet')}><Quote size={16} aria-hidden="true" /> Twitter Post</button>
        <button type="button" onclick={() => { menu.open = false; editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); }}><Table2 size={16} aria-hidden="true" /> Table</button>
      </div>
    </details>
  </div>
  {#if active('codeBlock')}
    <label class="rich-code-language">
      Code language
      <input list="code-languages" placeholder="Auto-detect" value={codeLanguage}
        onchange={(event) => editor.commands.updateAttributes('codeBlock', {
          language: event.currentTarget.value.trim().toLowerCase() || null
        })} />
    </label>
    <datalist id="code-languages">
      {#each codeLanguages as language}<option value={language}></option>{/each}
    </datalist>
  {/if}
  {#if panel}
    <form class="rich-insert-form" onsubmit={(event) => { event.preventDefault(); add(); }}
      onkeydown={(event) => { if (event.key === 'Escape') { event.preventDefault(); closePanel(); } }}>
      {#if panel === 'tweet'}
        <label>Twitter Post embed or URL<textarea rows="5" bind:value={html}></textarea></label>
      {:else if panel === 'html'}
        <label>HTML snippet<textarea rows="5" bind:value={html}></textarea></label>
        <label class="check"><input type="checkbox" bind:checked={keepHtml} /> Keep as an HTML block in Markdown</label>
      {:else}
        <label>URL<input type="text" inputmode="url" bind:this={urlInput} bind:value={url} /></label>
        <label>{panel === 'image' ? 'Alt text' : panel === 'link' ? 'Link text (optional)' : 'Label (optional)'}<input bind:value={title} /></label>
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="toolbar">
        <button type="submit" class="primary" {disabled}>{editingLink ? 'Save link' : `Insert ${panel === 'html' ? 'HTML' : panel === 'tweet' ? 'Twitter Post' : panel}`}</button>
        {#if visitHref}
          <a class="rich-visit-link" href={visitHref} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Open link</a>
        {/if}
        <button type="button" onclick={closePanel}>Cancel</button>
      </div>
    </form>
  {/if}
  <div class="rich-content article-content" class:reading-prose={reading} bind:this={host}></div>
</section>
