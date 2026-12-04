<script>
  import MiniSearch from 'minisearch';
  import { searchOptions } from './search.js';
  import ContentEntry from './ContentEntry.svelte';
  let { entry, entries, searchIndex, collection } = $props();
  let query = $state('');
  let category = $state('');
  let categories = $derived([...new Set(entries.flatMap(({ meta }) => meta.categories || []))].sort((a, b) => a.localeCompare(b)));
  let index = $derived(MiniSearch.loadJSON(searchIndex, searchOptions));
  let matches = $derived.by(() => {
    const bySlug = new Map(entries.map((item) => [item.slug, item]));
    const ranked = query.trim() ? index.search(query.trim()).map(({ id }) => bySlug.get(id)) : entries;
    return category ? ranked.filter(({ meta }) => meta.categories?.includes(category)) : ranked;
  });
</script>

<ContentEntry {entry} />
{#if entries.length}
  <div class="mt-8 flex flex-wrap items-end gap-4 text-sm">
    <label class="grid gap-1">
      Search {collection}
      <input class="border border-border px-3 py-2" type="search" bind:value={query} />
    </label>
    {#if categories.length}
      <label class="grid gap-1">
        Category
        <select class="border border-border bg-background px-3 py-2" bind:value={category}>
          <option value="">All categories</option>
          {#each categories as name}<option value={name}>{name}</option>{/each}
        </select>
      </label>
    {/if}
  </div>
  <p class="mt-4 text-sm text-muted-foreground" aria-live="polite">{matches.length} {matches.length === 1 ? 'result' : 'results'}</p>
  <ul class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
    {#each matches as item (item.slug)}
      <li class="border border-border p-5">
        <h2 class="font-heading text-xl font-semibold">
          <a class="text-primary underline-offset-4 hover:underline" href={`/${collection}/${item.slug}/`}>{item.meta.title}</a>
        </h2>
        {#if item.meta.overview}<p class="mt-2 text-sm leading-relaxed">{item.meta.overview}</p>{/if}
        {#if item.meta.categories?.length}<p class="mt-3 text-sm text-muted-foreground">{item.meta.categories.join(' · ')}</p>{/if}
        {#if item.meta.date}<time class="mt-3 block text-sm text-muted-foreground" datetime={item.meta.date}>{item.meta.date}</time>{/if}
      </li>
    {/each}
  </ul>
{/if}
