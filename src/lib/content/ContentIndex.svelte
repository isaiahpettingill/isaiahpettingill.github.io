<script>
  import { tick } from 'svelte';
  import { ArrowLeft, ArrowRight, FileText, Folder, Search } from '@lucide/svelte';
  import MiniSearch from 'minisearch';
  import { searchOptions } from './search.js';
  import ContentEntry from './ContentEntry.svelte';

  const pageSize = 9;
  let { entry, entries, searchIndex, collection } = $props();
  let query = $state('');
  let category = $state('');
  let page = $state(1);
  let summary = $state();
  let kind = $derived(collection === 'projects' ? 'Project' : 'Article');
  let Icon = $derived(collection === 'projects' ? Folder : FileText);
  let categories = $derived([...new Set(entries.flatMap(({ meta }) => meta.categories || []))].sort((a, b) => a.localeCompare(b)));
  let index = $derived(MiniSearch.loadJSON(searchIndex, searchOptions));
  let bySlug = $derived(new Map(entries.map((item) => [item.slug, item])));
  let matches = $derived.by(() => {
    const ranked = query.trim() ? index.search(query.trim()).map(({ id }) => bySlug.get(id)) : entries;
    return category ? ranked.filter(({ meta }) => meta.categories?.includes(category)) : ranked;
  });
  let pageCount = $derived(Math.max(1, Math.ceil(matches.length / pageSize)));
  let currentPage = $derived(Math.min(page, pageCount));
  let start = $derived((currentPage - 1) * pageSize);
  let visible = $derived(matches.slice(start, start + pageSize));

  async function goToPage(next) {
    page = next;
    await tick();
    summary?.scrollIntoView({ block: 'nearest' });
  }
</script>

<ContentEntry {entry} />

<section class="collection-index" aria-label={`${entry.meta.title} catalog`}>
  {#if entries.length}
    <div class="filters">
      <label class="search-field">
        <span>Search {collection}</span>
        <span class="search-input">
          <Search size={18} aria-hidden="true" />
          <input type="search" placeholder={`Find a ${kind.toLowerCase()}…`} bind:value={query} oninput={() => page = 1} />
        </span>
      </label>
      {#if categories.length}
        <label>
          <span>Category</span>
          <select bind:value={category} onchange={() => page = 1}>
            <option value="">All categories</option>
            {#each categories as name}<option value={name}>{name}</option>{/each}
          </select>
        </label>
      {/if}
    </div>

    <p class="result-count" aria-live="polite" bind:this={summary}>
      {#if matches.length}Showing {start + 1}–{start + visible.length} of {matches.length}
      {:else}No results{/if}
    </p>
    {#if visible.length}
      <ul class="card-grid" aria-label={`${kind} results`}>
        {#each visible as item (item.slug)}
          <li>
            <a class="entry-card" href={`/${collection}/${item.slug}/`}>
              <div class="card-cover">
                <Icon size={34} strokeWidth={1.3} aria-hidden="true" />
                {#if item.meta.cover}
                  <img src={item.meta.cover} alt={item.meta.coverAlt || ''} width="640" height="360"
                    loading="lazy" decoding="async" onerror={(event) => event.currentTarget.hidden = true} />
                {/if}
              </div>
              <div class="card-body">
                <p class="card-type">
                  {kind}{#if item.meta.date} <span aria-hidden="true">·</span> <time datetime={item.meta.date}>{item.meta.date}</time>{/if}
                </p>
                <h2>{item.meta.title}</h2>
                {#if item.meta.overview}<p class="card-summary">{item.meta.overview}</p>{/if}
                {#if item.meta.categories?.length}
                  <p class="card-categories">{item.meta.categories.join(' · ')}</p>
                {/if}
                <span class="card-arrow" aria-hidden="true"><ArrowRight size={18} /></span>
              </div>
            </a>
          </li>
        {/each}
      </ul>
      {#if pageCount > 1}
        <nav class="pagination" aria-label={`${kind} results pages`}>
          <button type="button" disabled={currentPage === 1} onclick={() => goToPage(currentPage - 1)}>
            <ArrowLeft size={16} aria-hidden="true" /> Previous
          </button>
          <span>Page {currentPage} of {pageCount}</span>
          <button type="button" disabled={currentPage === pageCount} onclick={() => goToPage(currentPage + 1)}>
            Next <ArrowRight size={16} aria-hidden="true" />
          </button>
        </nav>
      {/if}
    {:else}
      <div class="empty-state">
        <p>Try a different search or clear the filters.</p>
        <button type="button" onclick={() => { query = ''; category = ''; page = 1; }}>Clear filters</button>
      </div>
    {/if}
  {:else}
    <div class="empty-state">
      <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
      <p>No published {collection} yet.</p>
    </div>
  {/if}
</section>

<style>
  .collection-index { margin-top: 2rem; max-width: 85rem; }
  .filters { display: flex; flex-wrap: wrap; gap: .85rem; align-items: end; }
  .filters label { display: grid; gap: .35rem; font-size: .875rem; font-weight: 600; }
  .search-field { flex: 1 1 16rem; max-width: 30rem; }
  .search-input { position: relative; display: block; }
  .search-input :global(svg) { position: absolute; inset-inline-start: .85rem; top: .85rem; color: var(--muted-foreground); pointer-events: none; }
  input, select { width: 100%; min-height: 2.75rem; border: 1px solid var(--border); background: var(--background); padding: .55rem .8rem; font-weight: 400; }
  input { padding-inline-start: 2.5rem; }
  .result-count { margin-block: 1.25rem .75rem; color: var(--muted-foreground); font-size: .875rem; }
  .card-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  @media (min-width: 40rem) { .card-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (min-width: 65rem) { .card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  .entry-card { display: flex; flex-direction: column; height: 100%; border: 1px solid var(--border); background: var(--card); }
  .entry-card:hover, .entry-card:focus-visible { border-color: var(--primary); }
  .entry-card:hover h2, .entry-card:focus-visible h2 { color: var(--primary); }
  .card-cover { position: relative; display: grid; place-items: center; aspect-ratio: 16 / 9; background: linear-gradient(150deg, var(--muted), color-mix(in oklch, var(--primary) 14%, var(--background))); color: var(--primary); overflow: hidden; border-bottom: 1px solid var(--border); }
  .card-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .card-cover img[hidden] { display: none; }
  .card-body { position: relative; display: grid; gap: .5rem; align-content: start; padding: 1rem 2.6rem 1.1rem 1rem; overflow-wrap: anywhere; }
  .card-body h2 { font-family: var(--font-heading); font-size: 1.17rem; font-weight: 650; line-height: 1.35; }
  .card-summary { font-size: .875rem; line-height: 1.55; }
  .card-type, .card-categories { color: var(--muted-foreground); font-size: .8rem; }
  .card-arrow { position: absolute; inset-inline-end: 1rem; top: 1.1rem; color: var(--primary); }
  .pagination { display: flex; justify-content: space-between; align-items: center; gap: .5rem; margin-top: 1.25rem; font-size: .875rem; }
  button { display: inline-flex; align-items: center; gap: .4rem; min-height: 2.75rem; padding: .45rem .65rem; border: 1px solid var(--border); }
  button:not(:disabled) { cursor: pointer; }
  button:not(:disabled):hover { color: var(--primary); border-color: var(--primary); }
  button:disabled { opacity: .45; }
  .empty-state { display: grid; justify-items: start; gap: .7rem; padding: 1.4rem; border: 1px solid var(--border); background: var(--muted); }
  .empty-state :global(svg) { color: var(--primary); }
</style>
