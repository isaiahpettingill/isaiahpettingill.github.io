<script>
  import { tick } from 'svelte';
  import { ArrowLeft, ArrowRight, FileText, Folder, Search } from '@lucide/svelte';
  import MiniSearch from 'minisearch';
  import { searchOptions } from './search.js';
  import ContentEntry from './ContentEntry.svelte';
  import EntryCardGrid from './EntryCardGrid.svelte';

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
      <EntryCardGrid entries={visible} {collection} label={`${kind} results`} />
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
  .pagination { display: flex; justify-content: space-between; align-items: center; gap: .5rem; margin-top: 1.25rem; font-size: .875rem; }
  button { display: inline-flex; align-items: center; gap: .4rem; min-height: 2.75rem; padding: .45rem .65rem; border: 1px solid var(--border); }
  button:not(:disabled) { cursor: pointer; }
  button:not(:disabled):hover { color: var(--primary); border-color: var(--primary); }
  button:disabled { opacity: .45; }
  .empty-state { display: grid; justify-items: start; gap: .7rem; padding: 1.4rem; border: 1px solid var(--border); background: var(--muted); }
  .empty-state :global(svg) { color: var(--primary); }
</style>
