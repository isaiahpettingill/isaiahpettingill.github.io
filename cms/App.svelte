<script>
  import { onMount, tick } from 'svelte';
  import { EditorView, basicSetup } from 'codemirror';
  import { Compartment } from '@codemirror/state';
  import NavigationEditor from './NavigationEditor.svelte';
  import { markdown as markdownLanguage } from '@codemirror/lang-markdown';
  import { fields, aboutFields, linkFields, pageSlugs } from '../src/lib/content/model.js';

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
  let mobileNavOpen = $state(false);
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
  let isPage = $derived(document.collection === 'pages');
  let isFixedPage = $derived(isPage && pageSlugs.includes(document.slug) && Boolean(document.revision));
  let isAbout = $derived(isPage && document.slug === 'about');
  let slugEdited = false;
  let editor;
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
    categoryText = (entry.meta.categories || []).join(', ');
    socials = entry.meta.socials || [];
    htmlFile = entry.quarto ? `${entry.slug}.html` : '';
    slugEdited = Boolean(entry.slug);
    changed = false;
    synchronizing = true;
    if (editor) editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: entry.markdown } });
    synchronizing = false;
    await tick();
    queuePreview();
  }

  function changeEntry(entry) {
    if (changed && !window.confirm('Discard unsaved changes to this entry?')) return;
    return action('Opening entry…', async () => {
      await useEntry(entry.slug ? await api(`entry?${new URLSearchParams({ collection: entry.collection, slug: entry.slug })}`) : entry);
      showNavigation = false;
      mobileNavOpen = false;
    });
  }

  async function save() {
    const meta = { ...document.meta };
    if (!isPage) meta.categories = [...new Set(categoryText.split(',').map((value) => value.trim()).filter(Boolean))];
    if (isAbout) meta.socials = socials.filter((social) => social.label || social.url);
    const slug = isPage ? document.slug.replace(/^\/+|\/+$/g, '') : document.slug;
    const saved = await api('save', { ...document, slug, meta });
    await useEntry(saved);
    await loadWorkspace();
  }

  function titleChanged(event) {
    if (!slugEdited && !document.revision) {
      document.slug = event.currentTarget.value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }
  }

  function insert(text) {
    const selection = editor.state.selection.main;
    editor.dispatch({ changes: { from: selection.from, to: selection.to, insert: text },
      selection: { anchor: selection.from + text.length } });
    editor.focus();
  }

  function upload(event, photo = false) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    return action('Uploading media…', async () => {
      const { url, type } = await api('media?name=' + encodeURIComponent(file.name), file, true);
      if (photo) {
        document.meta.photo = url;
        changed = true;
      } else if (type.startsWith('image/')) {
        insert(`\n![${file.name.replace(/[\[\]]/g, '')}](${url})\n`);
      } else if (type.startsWith('video/') || type.startsWith('audio/')) {
        insert(`\n{{< ${type.split('/')[0]} "${url}" >}}\n`);
      } else {
        insert(`\n[Captions](${url})\n`);
      }
      await loadWorkspace();
    });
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
      mobileNavOpen = false;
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
    editor = new EditorView({
      doc: document.markdown,
      extensions: [basicSetup, editable.of(EditorView.editable.of(true)), markdownLanguage(), EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Markdown editor' }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || synchronizing) return;
          document.markdown = update.state.doc.toString();
          changed = true;
          queuePreview();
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
      editor.destroy();
    };
  });
</script>

<svelte:window onbeforeunload={warnUnsaved} />
<header class="cms-header">
  <h1>Portfolio CMS</h1>
  <div class="toolbar">
    <button disabled={Boolean(operation) || jobRunning} onclick={() => startJob('build')}>Build</button>
    <button class="primary" disabled={Boolean(operation) || jobRunning} onclick={() => startJob('publish')}>Publish</button>
  </div>
</header>

<div class="cms-layout">
  <aside class="cms-nav">
    <button class="mobile-workspace-toggle" aria-expanded={mobileNavOpen} onclick={() => mobileNavOpen = !mobileNavOpen}>Browse content and settings</button>
    <div class:mobile-open={mobileNavOpen} class="cms-nav-content">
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
    </div>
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
      <div class="properties">
        <label>Title<input bind:value={document.meta.title} oninput={titleChanged} /></label>
        {#if !isFixedPage}
          <label>{isPage ? 'Route' : 'Slug'}<input placeholder={isPage ? '/notes/setup/' : 'my-article'} bind:value={document.slug} readonly={Boolean(document.revision)} oninput={() => slugEdited = true} /></label>
        {/if}
        {#if !isPage}
          <label>Categories<input placeholder="Graphics, Research" bind:value={categoryText} /></label>
        {/if}
        <label>Format
          <select bind:value={document.meta.format} onchange={() => tick().then(queuePreview)}>
            <option value="markdown">Markdown</option>
            <option value="quarto">Rendered Quarto HTML</option>
          </select>
        </label>
        {#if !isFixedPage}
          <label class="check"><input type="checkbox" bind:checked={document.meta.draft} /> Draft</label>
        {/if}
      </div>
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
        <details class="metadata" open>
          <summary>Profile and social links</summary>
          <div class="properties">
            {#each Object.entries(aboutFields) as [key, label]}
              <label>{label}<input type={key === 'email' ? 'email' : 'text'} bind:value={document.meta[key]} /></label>
            {/each}
            <label>Upload profile picture<input type="file" accept="image/*" disabled={writesLocked} onchange={(event) => upload(event, true)} /></label>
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
      <div class="toolbar edit-tools">
        <button class="primary" disabled={writesLocked} onclick={() => action('Saving…', async () => { await save(); notice = 'Saved locally.'; })}>Save</button>
        {#if canEditBody}
          <label class="file-button">Upload media<input type="file" accept="image/*,video/*,audio/*,.vtt" disabled={writesLocked} onchange={(event) => upload(event)} /></label>
          <button onclick={() => insert('\n{{< iframe "https://example.com/embed" "Embedded content" >}}\n')}>Insert iframe</button>
          <button onclick={() => insert('\n{{< molab "https://marimo.app/github/OWNER/REPO/blob/main/notebook.py/wasm?embed=true" "Notebook" >}}\n')}>Insert notebook</button>
        {:else}
          <label class="file-button">Import HTML<input type="file" accept=".html,.htm,text/html" onchange={importQuarto} /></label>
          {#if htmlFile}<span>{htmlFile}</span>{/if}
        {/if}
      </div>
      <div class="editor-layout" class:single={!canEditBody}>
        <section hidden={!canEditBody}>
          <h2>Markdown</h2>
          <div class="editor" bind:this={editorHost}></div>
        </section>
        <section class="preview">
          <h2>Preview</h2>
          <div class="preview-body">
            <h3>{document.meta.title || 'Untitled'}</h3>
            {#if document.meta.overview}<div class="entry-overview">{document.meta.overview}</div>{/if}
            {#if previewError}<p class="error">{previewError}</p>{/if}
            <div class="article-content">{@html preview}</div>
          </div>
        </section>
      </div>
    </fieldset>
  </main>
</div>
