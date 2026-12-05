<script>
  import { onMount } from 'svelte';
  import { Editor } from '@tiptap/core';
  import { StarterKit } from '@tiptap/starter-kit';
  import { Markdown } from '@tiptap/markdown';
  import { Image } from '@tiptap/extension-image';
  import { TableKit } from '@tiptap/extension-table';
  import { TaskItem, TaskList } from '@tiptap/extension-list';
  import { webUrl } from '../src/lib/content/model.js';
  import { cleanHtml, RawHtml, SourceBlock, SourceInline } from './rich-markdown.js';

  let { initialMarkdown, onChange, onFiles, disabled, writesLocked } = $props();
  let host = $state();
  let editor = $state.raw();
  let toolbarVersion = $state(0);
  let menu = $state();
  let panel = $state('');
  let url = $state('');
  let title = $state('');
  let html = $state('');
  let keepHtml = $state(false);
  let error = $state('');
  let loaded;

  const formats = [
    ['Bold', 'bold', (chain) => chain.toggleBold()],
    ['Italic', 'italic', (chain) => chain.toggleItalic()],
    ['Strike', 'strike', (chain) => chain.toggleStrike()],
    ['Heading 2', 'heading', (chain) => chain.toggleHeading({ level: 2 }), { level: 2 }],
    ['Heading 3', 'heading', (chain) => chain.toggleHeading({ level: 3 }), { level: 3 }],
    ['Bullets', 'bulletList', (chain) => chain.toggleBulletList()],
    ['Numbered', 'orderedList', (chain) => chain.toggleOrderedList()],
    ['Checklist', 'taskList', (chain) => chain.toggleTaskList()],
    ['Quote', 'blockquote', (chain) => chain.toggleBlockquote()],
    ['Code block', 'codeBlock', (chain) => chain.toggleCodeBlock()]
  ];

  function makeEditor(source) {
    return new Editor({
      element: host,
      extensions: [
        StarterKit.configure({ link: { openOnClick: false }, underline: false }),
        Markdown,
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
        handlePaste(_view, event) {
          const clipboard = event.clipboardData;
          if (!clipboard || disabled) return false;
          const files = Array.from(clipboard.files);
          if (files.length) {
            onFiles(files);
            return true;
          }
          if (!clipboard.getData('text/html')) {
            const text = clipboard.getData('text/plain').trim();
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

  function choose(kind) {
    panel = kind;
    url = kind === 'molab' ? 'https://marimo.app/github/OWNER/REPO/blob/main/notebook.py/wasm?embed=true' : '';
    title = '';
    html = '';
    keepHtml = false;
    error = '';
    menu.open = false;
  }

  function add() {
    if (panel === 'html') {
      const cleaned = cleanHtml(html).trim();
      if (!cleaned) { error = 'Enter an HTML snippet with content.'; return; }
      if (keepHtml) insertSource(cleaned);
      else editor.commands.insertContent(cleaned, { contentType: 'html' });
    } else {
      const href = webUrl(url.trim(), true);
      if (!href) { error = 'Enter an HTTP(S) URL or a site path.'; return; }
      if (panel === 'image') {
        editor.commands.setImage({ src: href, alt: title });
      } else if (panel === 'link') {
        if (title || editor.state.selection.empty) {
          editor.commands.insertContent({
            type: 'text', text: title || href, marks: [{ type: 'link', attrs: { href } }]
          });
        } else editor.commands.setLink({ href });
      } else {
        const label = title.trim().replace(/["\r\n]/g, ' ');
        insertSource('{{< ' + panel + ' "' + href + '"' + (label ? ' "' + label + '"' : '') + ' >}}');
      }
    }
    panel = '';
    editor.commands.focus();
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
    {#each formats as [label, mark, change, attrs]}
      <button type="button" aria-pressed={active(mark, attrs)} onclick={() => change(editor.chain().focus()).run()}>{label}</button>
    {/each}
    <button type="button" aria-label="Undo" onclick={() => editor.chain().focus().undo().run()}>Undo</button>
    <button type="button" aria-label="Redo" onclick={() => editor.chain().focus().redo().run()}>Redo</button>
    <details class="rich-inserts" bind:this={menu}>
      <summary>Insert</summary>
      <div class="rich-insert-items">
        <label class="file-button">Upload media<input type="file" multiple accept="image/*,video/*,audio/*,.vtt" disabled={writesLocked} onchange={selectFiles} /></label>
        <button type="button" onclick={() => choose('image')}>Image URL</button>
        <button type="button" onclick={() => choose('video')}>Video URL</button>
        <button type="button" onclick={() => choose('audio')}>Audio URL</button>
        <button type="button" onclick={() => choose('link')}>Link</button>
        <button type="button" onclick={() => choose('iframe')}>Iframe</button>
        <button type="button" onclick={() => choose('molab')}>molab / marimo</button>
        <button type="button" onclick={() => choose('html')}>Paste HTML</button>
        <button type="button" onclick={() => { menu.open = false; editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); }}>Table</button>
      </div>
    </details>
  </div>
  {#if panel}
    <div class="rich-insert-form">
      {#if panel === 'html'}
        <label>HTML snippet<textarea rows="5" bind:value={html}></textarea></label>
        <label class="check"><input type="checkbox" bind:checked={keepHtml} /> Keep as an HTML block in Markdown</label>
      {:else}
        <label>URL<input type="text" inputmode="url" bind:value={url} /></label>
        <label>{panel === 'image' ? 'Alt text' : 'Label (optional)'}<input bind:value={title} /></label>
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="toolbar">
        <button type="button" class="primary" onclick={add}>Insert {panel === 'html' ? 'HTML' : panel}</button>
        <button type="button" onclick={() => panel = ''}>Cancel</button>
      </div>
    </div>
  {/if}
  <div class="rich-content article-content" bind:this={host}></div>
</section>
