<script>
  import { onMount, tick } from 'svelte';
  import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';
  import { clearWorkspace, readWorkspace, writeWorkspace } from './drafts.js';
  import { CodeXml, Eye, Menu, X } from '@lucide/svelte';
  import ContentEntry from '../src/lib/content/ContentEntry.svelte';
  import NavigationEditor from './NavigationEditor.svelte';
  import { fields, aboutFields, linkFields, pageSlugs, webUrl } from '../src/lib/content/model.js';

  const newDocument = (collection = 'articles') => ({
    collection, slug: '', meta: { title: '', format: 'markdown', draft: true }, markdown: '', quarto: '', revision: null
  });
  const lastRouteKey = 'portfolio-cms:last-route';
  const defaultRoute = '/new/articles';
  const entryUrl = ({ collection, slug }) => '/' + collection + '/' + slug.split('/').map(encodeURIComponent).join('/');
  let activeRoute = $state(null);
  let routeReady = false;
  let allowedNavigation;
  let storageError = $state('');
  let draftStorageAvailable = $state(true);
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
  let previewReturn = 'visual';
  let job = $state(null);
  let jobConnection = $state('');
  let jobTimer;
  let checkingJob = false;
  let stopped = false;
  let jobRunning = $derived(job?.state === 'running');
  let writesLocked = $derived(Boolean(job?.writesLocked));
  let routes = $derived(entries.filter((entry) => !entry.meta.draft).map(({ collection, slug, meta }) => ({
    href: collection === 'pages' ? (slug === 'home' ? '/' : `/${slug}/`) : `/${collection}/${slug}/`,
    label: meta.title
  })));
  let canEditBody = $derived(document.meta.format !== 'quarto');
  let showPreview = $derived(!showNavigation && (!canEditBody || (editorMode === 'source' && sourcePane === 'preview')));
  let moveTarget = $derived(document.collection === 'articles' ? 'projects' : 'articles');
  let moveLabel = $derived(moveTarget === 'projects' ? 'Projects' : 'Articles');
  let isPage = $derived(document.collection === 'pages');
  let isFixedPage = $derived(isPage && pageSlugs.includes(document.slug) && Boolean(document.revision));
  let isAbout = $derived(isPage && document.slug === 'about');
  let coverPreview = $derived(webUrl(document.meta.cover, true));
  let previewEntry = $derived({
    html: preview,
    meta: {
      ...document.meta,
      title: document.meta.title || 'Untitled',
      cover: coverPreview,
      photo: webUrl(document.meta.photo, true),
      ...Object.fromEntries(linkFields.map((key) => [key, webUrl(document.meta[key], true)])),
      socials: socials.filter(({ label, url }) => label?.trim() && webUrl(url))
    }
  });
  let pagePath = $derived.by(() => {
    const slug = document.slug.replace(/^\/+|\/+$/g, '');
    if (!slug || (isPage && slug === 'home')) return '/';
    return isPage ? `/${slug}/` : `/${document.collection}/${slug}/`;
  });
  let slugEdited = $state(false);
  let editor;
  let setSourceEditable;
  let sourceLoading;
  let RichEditor = $state();
  let richEditor = $state();
  let editorMode = $state('visual');
  let editorHost = $state();
  let previewTimer;
  let previewRequest;
  let renderedPreview;
  let synchronizing = false;

  async function api(path, data, raw = false, signal) {
    const response = await fetch('/api/' + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: { 'X-Local-CMS': '1', ...(raw ? {} : { 'Content-Type': 'application/json' }) },
      body: data === undefined || raw ? data : JSON.stringify(data),
      signal: signal ?? (data === undefined ? AbortSignal.timeout(8000) : undefined)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  function queuePreview() {
    clearTimeout(previewTimer);
    previewRequest?.abort();
    if (!showPreview) return;
    if (document.meta.format === 'quarto' && !document.quarto) {
      renderedPreview = undefined;
      preview = '';
      previewError = 'Choose a rendered Quarto HTML file to preview it.';
      return;
    }
    const source = canEditBody ? { markdown: document.markdown } : { quarto: document.quarto };
    if (renderedPreview && renderedPreview.markdown === source.markdown && renderedPreview.quarto === source.quarto) {
      previewError = '';
      return;
    }
    previewTimer = setTimeout(async () => {
      const request = new AbortController();
      previewRequest = request;
      try {
        const { html } = await api('preview', source, false, request.signal);
        if (!request.signal.aborted) {
          renderedPreview = source;
          preview = html;
          previewError = '';
        }
      } catch (error) {
        if (!request.signal.aborted) previewError = error.message;
      }
    }, 0);
  }

  async function loadEntries() {
    entries = await api('entries');
  }

  async function loadGitStatus() {
    const git = await api('status');
    details = [git.branch, git.changes || 'Working tree clean'].join('\n');
  }

  function refreshGitStatus() {
    if (window.document.querySelector('.git-status[open]')) {
      loadGitStatus().catch((error) => details = error.message);
    }
  }

  async function action(label, task) {
    if (operation) return;
    operation = label;
    setSourceEditable?.(false);
    notice = '';
    try { await task(); } catch (error) { notice = error.message; }
    finally {
      operation = '';
      setSourceEditable?.(true);
    }
  }

  async function useEntry(entry) {
    const sameEntry = document.collection === entry.collection && document.slug === entry.slug;
    clearTimeout(previewTimer);
    previewRequest?.abort();
    if (!sameEntry) {
      renderedPreview = undefined;
      preview = '';
    }
    previewError = '';
    document = entry;
    categoryText = (entry.meta.categories || []).join(', ');
    socials = entry.meta.socials || [];
    htmlFile = entry.quarto ? `${entry.slug}.html` : '';
    slugEdited = Boolean(entry.slug);
    changed = false;
    replaceSource();
    richEditor?.load(entry.markdown, !sameEntry);
    await tick();
    queuePreview();
  }

  function snapshot() {
    const view = { editorMode, sourcePane, entrySettingsOpen };
    if (showNavigation) return navigationDirty
      ? { ...view, navigation: $state.snapshot(navigation), navigationRevision }
      : view;
    return changed
      ? { ...view, entry: $state.snapshot(document), categoryText, socials: $state.snapshot(socials), htmlFile, slugEdited }
      : view;
  }

  $effect(() => {
    if (!activeRoute || !draftStorageAvailable) return;
    writeWorkspace(activeRoute, snapshot()).catch(() => {
      draftStorageAvailable = false;
      storageError = 'This browser could not keep a local draft. Save before leaving.';
    });
  });

  async function forgetWorkspace(path) {
    if (!draftStorageAvailable) return;
    try {
      await clearWorkspace(path);
    } catch {
      storageError = 'This browser could not clear the local draft.';
    }
  }

  async function restoreRoute({ reset = false } = {}) {
    const path = page.url.pathname;
    if (!reset && activeRoute === path) return;
    activeRoute = null;
    const route = page.data.cmsRoute;
    let stored;
    if (!reset && draftStorageAvailable) {
      try {
        stored = await readWorkspace(path);
      } catch {
        draftStorageAvailable = false;
        storageError = 'Local draft recovery is unavailable. Save before leaving this page.';
      }
    }
    showNavigation = route?.kind === 'navigation';
    navigationDirty = false;
    changed = false;
    editorMode = stored?.editorMode ?? 'visual';
    sourcePane = stored?.sourcePane ?? 'markdown';
    previewReturn = 'visual';
    entrySettingsOpen = stored?.entrySettingsOpen ?? !compactLayout.matches;

    if (showNavigation) {
      const settings = stored?.navigation
        ? { navigation: stored.navigation, revision: stored.navigationRevision }
        : await api('navigation');
      navigation = settings.navigation;
      navigationRevision = settings.revision;
      navigationDirty = Boolean(stored?.navigation);
    } else {
      const collection = route?.collection ?? 'articles';
      let entry = stored?.entry;
      if (!entry && route?.kind === 'entry') {
        entry = await api(`entry?${new URLSearchParams({ collection, slug: route.slug })}`);
      }
      await useEntry(entry ?? newDocument(collection));
      if (stored?.entry) {
        ({ categoryText, socials, htmlFile, slugEdited } = stored);
        changed = true;
        notice = 'Unsaved work restored.';
      } else if (!entry && route?.kind === 'entry') {
        if (reset) await forgetWorkspace(path);
        notice = 'This entry no longer exists. Choose another entry from the menu.';
        return;
      }
    }

    if (reset) await forgetWorkspace(path);
    activeRoute = path;
    try { localStorage.setItem(lastRouteKey, path); } catch { /* Direct bookmarks still work. */ }
    drawer?.close();
  }

  function resetWorkspace() {
    if (!window.confirm('Discard unsaved changes and reset this view?')) return;
    return action('Resetting…', async () => {
      await restoreRoute({ reset: true });
      notice = 'Local changes reset.';
    });
  }

  beforeNavigate(({ cancel, to, willUnload }) => {
    if (!willUnload && operation && to && ![activeRoute, allowedNavigation].includes(to.url.pathname)) cancel();
    if (willUnload && storageError && (changed || navigationDirty)) cancel();
  });

  afterNavigate(() => {
    if (routeReady && activeRoute !== page.url.pathname) action('Opening…', restoreRoute);
  });

  async function save(moveTo) {
    const meta = { ...document.meta };
    if (!isPage) meta.categories = [...new Set(categoryText.split(',').map((value) => value.trim()).filter(Boolean))];
    if (isAbout) meta.socials = socials.filter((social) => social.label || social.url);
    const slug = isPage ? document.slug.replace(/^\/+|\/+$/g, '') : document.slug;
    const saved = await api('save', { ...document, slug, meta, moveTo });
    const previous = activeRoute;
    const path = entryUrl(saved);
    if (previous !== path) {
      activeRoute = null;
      if (previous) await forgetWorkspace(previous);
    }
    await useEntry(saved);
    activeRoute = path;
    if (previous !== path) {
      // Save replaces a new-entry or moved-entry URL with its canonical location.
      try { localStorage.setItem(lastRouteKey, path); } catch { /* Direct bookmarks still work. */ }
      await goto(path, { replaceState: true, reset: false });
    }
    await loadEntries();
    refreshGitStatus();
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
    const wasSource = editorMode === 'source';
    sourcePane = pane;
    await changeMode('source');
    await tick();
    if (wasSource) queuePreview();
    if (pane === 'markdown') editor?.requestMeasure();
  }

  function togglePreview() {
    if (showPreview) return previewReturn === 'markdown' ? selectSourcePane('markdown') : changeMode('visual');
    previewReturn = editorMode === 'source' ? 'markdown' : 'visual';
    return selectSourcePane('preview');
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
      refreshGitStatus();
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

  async function saveNavigation() {
    const saved = await api('navigation', { navigation, revision: navigationRevision });
    navigation = saved.navigation;
    navigationRevision = saved.revision;
    navigationDirty = false;
    refreshGitStatus();
  }

  function startJob(kind) {
    return action('Preparing background job…', async () => {
      if (changed) await save();
      if (navigationDirty) await saveNavigation();
      job = await api(kind, kind === 'publish' ? { message } : {});
      scheduleJobPoll(0);
    });
  }

  async function pollJob() {
    if (checkingJob) return;
    checkingJob = true;
    const before = job;
    try {
      const latest = await api('job');
      if (!stopped && job === before) {
        if (JSON.stringify(latest) !== JSON.stringify(before)) job = latest;
        jobConnection = '';
        if (latest && latest.state !== 'running' && (before?.state === 'running' || latest.id !== before?.id)) {
          refreshGitStatus();
        }
      }
    } catch {
      if (jobRunning) jobConnection = 'Waiting to reconnect to the CMS…';
    } finally {
      checkingJob = false;
      if (!stopped) scheduleJobPoll(jobRunning ? 1000 : 15_000);
    }
  }

  function scheduleJobPoll(delay) {
    clearTimeout(jobTimer);
    jobTimer = setTimeout(pollJob, delay);
  }

  function warnUnsaved(event) {
    if (storageError && (changed || navigationDirty)) event.preventDefault();
  }

  $effect(() => {
    if (!activeRoute || showNavigation || !canEditBody || editorMode !== 'visual' || RichEditor) return;
    import('./RichEditor.svelte').then(({ default: component }) => {
      if (!stopped) RichEditor = component;
    }).catch((error) => notice = error.message);
  });

  $effect(() => {
    if (!activeRoute || showNavigation || !canEditBody || editorMode !== 'source' || sourcePane !== 'markdown') return;
    sourceLoading ??= Promise.all([
      import('codemirror'),
      import('@codemirror/state'),
      import('@codemirror/lang-markdown'),
      import('@codemirror/language-data')
    ]).then(([{ EditorView, basicSetup }, { Compartment }, { markdown }, { languages }]) => {
      if (stopped) return;
      const editable = new Compartment();
      editor = new EditorView({
        doc: document.markdown,
        extensions: [basicSetup, editable.of(EditorView.editable.of(!operation)), markdown({ codeLanguages: languages }),
          EditorView.lineWrapping, EditorView.contentAttributes.of({ 'aria-label': 'Markdown editor' }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !synchronizing) updateMarkdown(update.state.doc.toString());
          })],
        parent: editorHost
      });
      setSourceEditable = (enabled) => editor.dispatch({ effects: editable.reconfigure(EditorView.editable.of(enabled)) });
    }).catch((error) => {
      sourceLoading = undefined;
      notice = error.message;
    });
  });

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
      window.document.documentElement.style.setProperty('--cms-header-height', header.getBoundingClientRect().height + 'px');
      if (shifted) {
        headerShell.style.setProperty('--cms-viewport-top', Math.max(0, viewport.offsetTop) + 'px');
      }
      headerShell.classList.toggle('viewport-shifted', Boolean(shifted));
    }
    const headerObserver = new ResizeObserver(positionHeader);
    headerObserver.observe(header);
    viewport?.addEventListener('resize', positionHeader);
    viewport?.addEventListener('scroll', positionHeader);
    compactLayout.addEventListener('change', positionHeader);

    async function initialize() {
      loadEntries().catch(() => {
        if (!notice) notice = 'The content list could not be loaded. You can still edit the open entry.';
      });
      if (page.url.pathname === '/') {
        let last;
        try { last = localStorage.getItem(lastRouteKey); } catch { /* Use the default route. */ }
        const target = last && /^\/(?:navigation$|(?:new|articles|projects|pages)\/)/.test(last) ? last : defaultRoute;
        allowedNavigation = target;
        try { await goto(target, { replaceState: true }); } finally { allowedNavigation = undefined; }
      }
      routeReady = true;
      await restoreRoute();
    }
    action('Loading workspace…', initialize);
    queuePreview();
    pollJob();
    const checkVisibleJob = () => {
      if (!window.document.hidden) scheduleJobPoll(0);
    };
    window.document.addEventListener('visibilitychange', checkVisibleJob);
    return () => {
      stopped = true;
      clearTimeout(jobTimer);
      window.document.removeEventListener('visibilitychange', checkVisibleJob);
      clearTimeout(previewTimer);
      previewRequest?.abort();
      compactLayout.removeEventListener('change', syncLayout);
      compactLayout.removeEventListener('change', positionHeader);
      viewport?.removeEventListener('resize', positionHeader);
      viewport?.removeEventListener('scroll', positionHeader);
      headerObserver.disconnect();
      window.document.documentElement.style.removeProperty('--cms-header-height');
      editor?.destroy();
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
    <a class="create navigation-settings" href="/navigation" aria-current={showNavigation ? 'page' : undefined} class:active={showNavigation}>Site navigation</a>
    {#each [['pages', 'Pages', 'New page'], ['articles', 'Articles', 'New article'], ['projects', 'Projects', 'New project']] as [collection, label, createLabel]}
      <h2>{label}</h2>
      {#if createLabel}<a class="create" href={'/new/' + collection}>{createLabel} +</a>{/if}
      <ul>
        {#each entries.filter((entry) => entry.collection === collection) as entry (entry.slug)}
          <li><a href={entryUrl(entry)} class:active={activeRoute === entryUrl(entry)} aria-current={activeRoute === entryUrl(entry) ? 'page' : undefined}>
            {entry.collection === 'pages' && entry.slug === 'home' ? 'Home / landing' : entry.meta.title}{entry.meta.draft ? ' (draft)' : ''}
          </a></li>
        {/each}
      </ul>
    {/each}
    <details class="git-status" ontoggle={refreshGitStatus}>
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
    <div class="workspace-status">
      <div class="status" aria-live="polite">{operation || notice || storageError || ((changed || navigationDirty) ? 'Unsaved changes' : '')}</div>
      {#if changed || navigationDirty}
        <button type="button" disabled={Boolean(operation)} onclick={resetWorkspace}>Reset unsaved changes</button>
      {/if}
    </div>
    {#if showNavigation && navigation}
      <NavigationEditor bind:navigation bind:dirty={navigationDirty} disabled={Boolean(operation)}
        {writesLocked} {routes} save={() => action('Saving navigation…', saveNavigation)} />
    {/if}
    <fieldset class="entry-workbench" hidden={showNavigation} disabled={Boolean(operation)} oninput={() => changed = true}>
      <div class="entry-inspector">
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
      </div>
      <div class="entry-pane">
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
            <div class="toolbar editor-mode" role="group" aria-label="Editor view">
              <button type="button" class="view-icon" aria-label="Raw Markdown" title="Raw Markdown"
                aria-pressed={editorMode === 'source' && sourcePane === 'markdown'}
                onclick={() => editorMode === 'source' && sourcePane === 'markdown' ? changeMode('visual') : selectSourcePane('markdown')}><CodeXml size={18} aria-hidden="true" /></button>
              <button type="button" class="view-icon" aria-label="Preview" title="Preview" aria-pressed={showPreview}
                onclick={togglePreview}><Eye size={18} aria-hidden="true" /></button>
            </div>
          {:else}
            <label class="file-button">Import HTML<input type="file" accept=".html,.htm,text/html" onchange={importQuarto} /></label>
            {#if htmlFile}<span>{htmlFile}</span>{/if}
          {/if}
        </div>
        <div hidden={!canEditBody || editorMode !== 'visual'}>
          {#if RichEditor}
            <RichEditor bind:this={richEditor} initialMarkdown={document.markdown} onChange={updateMarkdown}
              onFiles={uploadFiles} disabled={Boolean(operation)} {writesLocked} {pagePath} reading={!isPage} />
          {/if}
        </div>
        <div class="editor" hidden={!canEditBody || editorMode !== 'source' || sourcePane !== 'markdown'} bind:this={editorHost}></div>
        {#if showPreview}
          <section class="site-preview" aria-label="Published layout preview" tabindex="0">
            <div class="site-content">
              {#if previewError}<p class="error" role="status">{previewError}</p>{/if}
              <ContentEntry entry={previewEntry} home={isPage && document.slug === 'home'} about={isAbout} reading={!isPage} />
            </div>
          </section>
        {/if}
      </div>
    </fieldset>
  </main>
</div>
