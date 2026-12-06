<script>
  import { onMount, tick } from 'svelte';
  import { Menu, X } from '@lucide/svelte';
  import { EditorView, basicSetup } from 'codemirror';
  import { Compartment } from '@codemirror/state';
  import RichEditor from './RichEditor.svelte';
  import NavigationEditor from './NavigationEditor.svelte';
  import { languages } from '@codemirror/language-data';
  import { markdown as markdownLanguage } from '@codemirror/lang-markdown';
  import { fields, aboutFields, linkFields, pageSlugs, webUrl } from '../src/lib/content/model.js';

  const newDocument = (collection = 'articles') => ({
    collection, slug: '', meta: { title: '', format: 'markdown', draft: true }, markdown: '', quarto: '', revision: null
  });
  let entries = $state([]);
  let document = $state(newDocument());
  let categoryText = $state('');
  let socials = $state([]);
  let htmlFile = $state('');
  let preview = $state('');
  let previewError = $state('');
  let notice = $state('');
  let details = $state('');
  let operation = $state('');
  let message = $state('Publish site content');
  let changed = $state(false);
  let navigation = $state(null);
  let navigationRevision;
  let navigationDirty = $state(false);
  let showNavigation = $state(false);
  let headerShell = $state();
  let drawer = $state();
  let drawerOpen = $state(false);
  const compactLayout = window.matchMedia('(max-width: 800px)');
  let entrySettingsOpen = $state(!compactLayout.matches);
  let sourcePane = $state('markdown');
  let job = $state(null);
  let jobConnection = $state('');
  let jobTimer;
  let stopped = false;
  const editable = new Compartment();
  let jobRunning = $derived(job?.state === 'running');
  let writesLocked = $derived(Boolean(job?.writesLocked));
  let routes = $derived(entries.filter((entry) => !entry.meta.draft).map(({ collection, slug, meta }) => ({
    href: collection === 'pages' ? (slug === 'home' ? '/' : `/${slug}/`) : `/${collection}/${slug}/`,
    label: meta.title
  })));
  let canEditBody = $derived(document.meta.format !== 'quarto');
  let moveTarget = $derived(document.collection === 'articles' ? 'projects' : 'articles');
  let moveLabel = $derived(moveTarget === 'projects' ? 'Projects' : 'Articles');
  let isPage = $derived(document.collection === 'pages');
  let isFixedPage = $derived(isPage && pageSlugs.includes(document.slug) && Boolean(document.revision));
  let isAbout = $derived(isPage && document.slug === 'about');
  let coverPreview = $derived(webUrl(document.meta.cover, true));
  let pagePath = $derived.by(() => {
    const slug = document.slug.replace(/^\/+|\/+$/g, '');
    if (!slug || (isPage && slug === 'home')) return '/';
    return isPage ? `/${slug}/` : `/${document.collection}/${slug}/`;
  });
  let slugEdited = false;
  let editor;
  let richEditor = $state();
  let editorMode = $state('visual');
  let editorHost = $state();
  let previewTimer;
  let previewRequest;
  let synchronizing = false;

  async function api(path, data, raw = false, signal) {
    const response = await fetch('/api/' + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: { 'X-Local-CMS': '1', ...(raw ? {} : { 'Content-Type': 'application/json' }) },
      body: data === undefined || raw ? data : JSON.stringify(data), signal
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  function queuePreview() {
    clearTimeout(previewTimer);
    previewRequest?.abort();
    if (canEditBody && editorMode === 'visual') return;
    if (document.meta.format === 'quarto' && !document.quarto) {
      preview = '';
      previewError = 'Choose a rendered Quarto HTML file to preview it.';
      return;
    }
    previewTimer = setTimeout(async () => {
      const request = new AbortController();
      previewRequest = request;
      try {
        const { html } = await api('preview', {
          markdown: document.markdown, quarto: canEditBody ? '' : document.quarto
        }, false, request.signal);
        if (!request.signal.aborted) {
          preview = html;
          previewError = '';
        }
      } catch (error) {
        if (!request.signal.aborted) previewError = error.message;
      }
    }, 250);
  }

  async function loadWorkspace() {
    const [documents, git] = await Promise.all([api('entries'), api('status')]);
    entries = documents;
    details = [git.branch, git.changes || 'Working tree clean'].join('\n');
  }

  async function action(label, task) {
    if (operation) return;
    operation = label;
    editor?.dispatch({ effects: editable.reconfigure(EditorView.editable.of(false)) });
    notice = '';
    try { await task(); } catch (error) { notice = error.message; }
    finally {
      operation = '';
      editor?.dispatch({ effects: editable.reconfigure(EditorView.editable.of(true)) });
    }
  }

  async function useEntry(entry) {
    document = entry;
    sourcePane = 'markdown';
    categoryText = (entry.meta.categories || []).join(', ');
    socials = entry.meta.socials || [];
    htmlFile = entry.quarto ? `${entry.slug}.html` : '';
    slugEdited = Boolean(entry.slug);
    changed = false;
    replaceSource();
    richEditor?.load(entry.markdown, true);
    await tick();
    queuePreview();
  }

  function changeEntry(entry) {
    if (changed && !window.confirm('Discard unsaved changes to this entry?')) return;
    return action('Opening entry…', async () => {
      await useEntry(entry.slug ? await api(`entry?${new URLSearchParams({ collection: entry.collection, slug: entry.slug })}`) : entry);
      showNavigation = false;
      drawer?.close();
    });
  }

  async function save(moveTo) {
    const meta = { ...document.meta };
    if (!isPage) meta.categories = [...new Set(categoryText.split(',').map((value) => value.trim()).filter(Boolean))];
    if (isAbout) meta.socials = socials.filter((social) => social.label || social.url);
    const slug = isPage ? document.slug.replace(/^\/+|\/+$/g, '') : document.slug;
    const saved = await api('save', { ...document, slug, meta, moveTo });
    await useEntry(saved);
    await loadWorkspace();
  }

  function saveLocally() {
    if (writesLocked) return;
    return action('Saving…', async () => {
      await save();
      notice = 'Saved locally.';
    });
  }

  function handleSaveShortcut(event) {
    if (showNavigation || event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey
      || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
    event.preventDefault();
    if (!event.repeat) saveLocally();
  }

  function titleChanged(event) {
    if (!slugEdited && !document.revision) {
      document.slug = event.currentTarget.value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }
  }

  function replaceSource() {
    if (!editor || editor.state.doc.toString() === document.markdown) return;
    synchronizing = true;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: document.markdown } });
    synchronizing = false;
  }

  async function selectSourcePane(pane) {
    sourcePane = pane;
    await tick();
    if (pane === 'markdown') editor?.requestMeasure();
  }

  async function changeMode(mode) {
    if (editorMode === mode) return;
    if (mode === 'source') replaceSource();
    else richEditor?.load(document.markdown);
    editorMode = mode;
    await tick();
    queuePreview();
  }

  function updateMarkdown(markdown) {
    if (document.markdown === markdown) return;
    document.markdown = markdown;
    changed = true;
    queuePreview();
  }

  function uploadName(file) {
    if (/\.[a-z0-9]+$/i.test(file.name)) return file.name;
    const extension = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'video/quicktime': 'mov' }[file.type]
      || file.type.split('/')[1];
    return extension ? (file.name || 'clipboard') + '.' + extension : file.name;
  }

  function uploadFiles(files, imageField) {
    if (writesLocked) {
      notice = 'Uploads resume after the local build and Git steps.';
      return;
    }
    return action(imageField === 'cover' ? 'Uploading cover image…' : 'Uploading media…', async () => {
      for (const file of files) {
        const filename = uploadName(file);
        const media = await api('media?name=' + encodeURIComponent(filename), file, true);
        if (imageField) {
          document.meta[imageField] = media.url;
          changed = true;
        } else {
          richEditor.insertMedia(media, filename);
        }
      }
      await loadWorkspace();
    });
  }

  function uploadImage(event, field) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(uploadName(file))) {
      notice = 'Choose a PNG, JPEG, WebP, GIF, or AVIF image.';
      return;
    }
    uploadFiles([file], field);
  }

  function importQuarto(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    return action('Reading Quarto HTML…', async () => {
      if (file.size > 90 * 1024 * 1024) throw new Error('Choose an HTML file of at most 90 MiB.');
      document.quarto = await file.text();
      htmlFile = file.name;
      changed = true;
      queuePreview();
    });
  }

  async function openNavigation() {
    return action('Opening navigation…', async () => {
      if (!navigation) {
        const saved = await api('navigation');
        navigation = saved.navigation;
        navigationRevision = saved.revision;
      }
      showNavigation = true;
      drawer?.close();
    });
  }

  async function saveNavigation() {
    const saved = await api('navigation', { navigation, revision: navigationRevision });
    navigation = saved.navigation;
    navigationRevision = saved.revision;
    navigationDirty = false;
    await loadWorkspace();
  }

  function startJob(kind) {
    return action('Preparing background job…', async () => {
      if (changed) await save();
      if (navigationDirty) await saveNavigation();
      job = await api(kind, kind === 'publish' ? { message } : {});
    });
  }

  async function pollJob() {
    const before = job;
    try {
      const latest = await api('job');
      if (!stopped && job === before) {
        job = latest;
        jobConnection = '';
        if (latest && latest.state !== 'running' && (before?.state === 'running' || latest.id !== before?.id)) {
          await loadWorkspace();
        }
      }
    } catch {
      if (jobRunning) jobConnection = 'Waiting to reconnect to the CMS…';
    } finally {
      if (!stopped) jobTimer = setTimeout(pollJob, 1000);
    }
  }

  function warnUnsaved(event) {
    if (changed || navigationDirty) event.preventDefault();
  }

  onMount(() => {
    const syncLayout = ({ matches }) => {
      entrySettingsOpen = !matches;
      if (!matches) drawer?.close();
    };
    compactLayout.addEventListener('change', syncLayout);

    const viewport = window.visualViewport;
    const header = headerShell.firstElementChild;
    function positionHeader() {
      const shifted = compactLayout.matches && viewport
        && (viewport.offsetTop > 0 || window.document.documentElement.clientHeight - viewport.height > 80);
      if (shifted) {
        headerShell.style.setProperty('--cms-header-height', header.getBoundingClientRect().height + 'px');
        headerShell.style.setProperty('--cms-viewport-top', Math.max(0, viewport.offsetTop) + 'px');
      }
      headerShell.classList.toggle('viewport-shifted', Boolean(shifted));
    }
    const headerObserver = new ResizeObserver(positionHeader);
    headerObserver.observe(header);
    viewport?.addEventListener('resize', positionHeader);
    viewport?.addEventListener('scroll', positionHeader);
    compactLayout.addEventListener('change', positionHeader);

    editor = new EditorView({
      doc: document.markdown,
      extensions: [basicSetup, editable.of(EditorView.editable.of(true)), markdownLanguage({ codeLanguages: languages }), EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Markdown editor' }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || synchronizing) return;
          updateMarkdown(update.state.doc.toString());
        })],
      parent: editorHost
    });
    action('Loading workspace…', loadWorkspace);
    queuePreview();
    pollJob();
    return () => {
      stopped = true;
      clearTimeout(jobTimer);
      clearTimeout(previewTimer);
      previewRequest?.abort();
      compactLayout.removeEventListener('change', syncLayout);
      compactLayout.removeEventListener('change', positionHeader);
      viewport?.removeEventListener('resize', positionHeader);
      viewport?.removeEventListener('scroll', positionHeader);
      headerObserver.disconnect();
      editor.destroy();
    };
  });
</script>

<svelte:window onbeforeunload={warnUnsaved} onkeydown={handleSaveShortcut} />
<div class="cms-header-shell" bind:this={headerShell}>
<header class="cms-header">
  <button type="button" class="mobile-menu" aria-label="Open menu" aria-controls="cms-drawer" aria-expanded={drawerOpen}
    onclick={() => { drawer.showModal(); drawerOpen = true; }}><Menu size={20} aria-hidden="true" /></button>
  <h1>Portfolio CMS</h1>
  <div class="toolbar">
    {#if !showNavigation}
      <button class="mobile-save" disabled={Boolean(operation) || writesLocked} onclick={saveLocally}>Save</button>
    {/if}
    <button disabled={Boolean(operation) || jobRunning} onclick={() => startJob('build')}>Build</button>
    <button class="primary" disabled={Boolean(operation) || jobRunning} onclick={() => startJob('publish')}>Publish</button>
  </div>
</header>
</div>

{#snippet workspaceNavigation()}
    <button class="create navigation-settings" class:active={showNavigation} onclick={openNavigation}>Site navigation</button>
    {#each [['pages', 'Pages', 'New page'], ['articles', 'Articles', 'New article'], ['projects', 'Projects', 'New project']] as [collection, label, createLabel]}
      <h2>{label}</h2>
      {#if createLabel}<button class="create" onclick={() => changeEntry(newDocument(collection))}>{createLabel} +</button>{/if}
      <ul>
        {#each entries.filter((entry) => entry.collection === collection) as entry (entry.slug)}
          <li><button class:active={document.slug === entry.slug && document.collection === collection} onclick={() => changeEntry(entry)}>
            {entry.collection === 'pages' && entry.slug === 'home' ? 'Home / landing' : entry.meta.title}{entry.meta.draft ? ' (draft)' : ''}
          </button></li>
        {/each}
      </ul>
    {/each}
    <details class="git-status">
      <summary>Git status</summary>
      <pre>{details}</pre>
      <label>Commit message<input bind:value={message} /></label>
    </details>
{/snippet}

<dialog id="cms-drawer" class="cms-drawer" aria-labelledby="cms-drawer-title" bind:this={drawer}
  onclose={() => drawerOpen = false}
  onpointerdown={(event) => {
    if (event.target === drawer && event.clientX > drawer.getBoundingClientRect().right) drawer.close();
  }}>
  <div class="drawer-heading">
    <h2 id="cms-drawer-title">Content and settings</h2>
    <button type="button" aria-label="Close menu" onclick={() => drawer.close()}><X size={20} aria-hidden="true" /></button>
  </div>
  {@render workspaceNavigation()}
</dialog>

<div class="cms-layout">
  <aside class="cms-nav" aria-label="Content and settings">
    {@render workspaceNavigation()}
  </aside>

  <main class="workspace">
    {#if job}
      <div class="job-status" class:failed={job.state === 'failed'} aria-live="polite">
        <strong>{job.kind === 'publish' ? 'Publish' : 'Build'}</strong>
        <span>{jobConnection || job.status}</span>
        {#if job.result?.workflow}<a href={job.result.workflow} target="_blank" rel="noopener noreferrer">Deployment ↗</a>{/if}
        {#if job.error}<details><summary>Job log</summary><pre>{job.error}</pre></details>{/if}
        {#if writesLocked}<small>Keep editing. Saving and uploads resume after the local build and Git steps.</small>{/if}
      </div>
    {/if}
    <div class="status" aria-live="polite">{operation || notice || ((changed || navigationDirty) ? 'Unsaved changes' : '')}</div>
    {#if showNavigation && navigation}
      <NavigationEditor bind:navigation bind:dirty={navigationDirty} disabled={Boolean(operation)}
        {writesLocked} {routes} save={() => action('Saving navigation…', saveNavigation)} />
    {/if}
    <fieldset hidden={showNavigation} disabled={Boolean(operation)} oninput={() => changed = true}>
      <label class="entry-title-field">Title<input bind:value={document.meta.title} oninput={titleChanged} /></label>
      <details class="entry-settings" bind:open={entrySettingsOpen}>
        <summary>Entry settings</summary>
        <div class="properties">
          {#if !isFixedPage}
            <label>{isPage ? 'Route' : 'Slug'}<input placeholder={isPage ? '/notes/setup/' : 'my-article'} bind:value={document.slug} readonly={Boolean(document.revision)} oninput={() => slugEdited = true} /></label>
          {/if}
          {#if !isPage}
            <label>Categories<input placeholder="Graphics, Research" bind:value={categoryText} /></label>
            <label>Publication date<input type="date" bind:value={document.meta.date} /></label>
          {/if}
          <label>Format
            <select bind:value={document.meta.format} onchange={() => tick().then(queuePreview)}>
              <option value="markdown">Markdown</option>
              <option value="quarto">Rendered Quarto HTML</option>
            </select>
          </label>
          {#if !isFixedPage}
            <label class="check draft-toggle"><input type="checkbox" bind:checked={document.meta.draft} /> Draft</label>
          {/if}
        </div>
        <details class="metadata cover-image">
          <summary>Page cover</summary>
          <div class="properties">
            <label>Cover title (optional)<input placeholder={document.meta.title || 'Use page title'} bind:value={document.meta.coverTitle} /></label>
            <label>Cover image URL<input type="text" inputmode="url" placeholder="/images/cover.jpg or https://…" bind:value={document.meta.cover} /></label>
            <label>Upload cover image<input type="file" accept=".png,.jpg,.jpeg,.webp,.gif,.avif" disabled={writesLocked} onchange={(event) => uploadImage(event, 'cover')} /></label>
            <label>Cover image alt text (optional)<input bind:value={document.meta.coverAlt} /></label>
          </div>
          {#if coverPreview}
            <img class="cover-preview" src={coverPreview} alt={document.meta.coverAlt || ''} />
          {/if}
        </details>
        {#if !isPage}
          <details class="metadata">
            <summary>Article and project details</summary>
            <div class="properties">
              {#each Object.entries(fields) as [key, label]}
                <label class:wide={key === 'overview' || key === 'credits'}>{label}
                  {#if key === 'overview' || key === 'credits'}
                    <textarea rows="2" bind:value={document.meta[key]}></textarea>
                  {:else}
                    <input placeholder={linkFields.includes(key) ? 'https://' : ''} bind:value={document.meta[key]} />
                  {/if}
                </label>
              {/each}
            </div>
          </details>
        {/if}
        {#if isAbout}
          <details class="metadata">
            <summary>Profile and social links</summary>
            <div class="properties">
              {#each Object.entries(aboutFields) as [key, label]}
                <label>{label}<input type={key === 'email' ? 'email' : 'text'} bind:value={document.meta[key]} /></label>
              {/each}
              <label>Upload profile picture<input type="file" accept="image/*" disabled={writesLocked} onchange={(event) => uploadImage(event, 'photo')} /></label>
              {#each socials as social, index}
                <div class="social-row">
                  <label>Social label<input bind:value={social.label} /></label>
                  <label>Social URL<input bind:value={social.url} /></label>
                  <button onclick={() => { socials = socials.filter((_, i) => i !== index); changed = true; }}>Remove</button>
                </div>
              {/each}
            </div>
            <button onclick={() => socials = [...socials, { label: '', url: '' }]}>Add social link</button>
          </details>
        {/if}
      </details>
      <div class="toolbar edit-tools">
        <button class="primary desktop-save" disabled={writesLocked} aria-keyshortcuts="Control+S Meta+S" onclick={saveLocally}>Save</button>
        {#if !isPage && document.revision}
          <button type="button" disabled={writesLocked} onclick={() => action('Moving entry…', async () => {
            const destination = moveLabel;
            await save(moveTarget);
            notice = 'Moved to ' + destination + '.';
          })}>Move to {moveLabel}</button>
        {/if}
        {#if canEditBody}
          <div class="toolbar editor-mode" aria-label="Editor mode">
            <button type="button" aria-pressed={editorMode === 'visual'} onclick={() => changeMode('visual')}>Visual</button>
            <button type="button" aria-pressed={editorMode === 'source'} onclick={() => changeMode('source')}>Markdown + preview</button>
          </div>
        {:else}
          <label class="file-button">Import HTML<input type="file" accept=".html,.htm,text/html" onchange={importQuarto} /></label>
          {#if htmlFile}<span>{htmlFile}</span>{/if}
        {/if}
      </div>
      <div hidden={!canEditBody || editorMode !== 'visual'}>
        <RichEditor bind:this={richEditor} initialMarkdown={document.markdown} onChange={updateMarkdown}
          onFiles={uploadFiles} disabled={Boolean(operation)} {writesLocked} {pagePath} />
      </div>
      {#if canEditBody && editorMode === 'source'}
        <div class="toolbar source-pane-controls" aria-label="Markdown editor view">
          <button type="button" aria-pressed={sourcePane === 'markdown'} onclick={() => selectSourcePane('markdown')}>Markdown</button>
          <button type="button" aria-pressed={sourcePane === 'preview'} onclick={() => selectSourcePane('preview')}>Preview</button>
        </div>
      {/if}
      <div class="editor-layout" hidden={canEditBody && editorMode !== 'source'} class:single={!canEditBody}>
        <section class:mobile-pane-hidden={sourcePane !== 'markdown'} hidden={!canEditBody}>
          <h2>Markdown</h2>
          <div class="editor" bind:this={editorHost}></div>
        </section>
        <section class="preview" class:mobile-pane-hidden={canEditBody && sourcePane !== 'preview'}>
          <h2>Preview</h2>
          <div class="preview-body">
            <h3>{document.meta.coverTitle?.trim() || document.meta.title || 'Untitled'}</h3>
            {#if document.meta.overview}<div class="entry-overview">{document.meta.overview}</div>{/if}
            {#if previewError}<p class="error">{previewError}</p>{/if}
            <div class="article-content">{@html preview}</div>
          </div>
        </section>
      </div>
    </fieldset>
  </main>
</div>
