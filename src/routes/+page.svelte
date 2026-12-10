<script>
  import ContentEntry from '#lib/content/ContentEntry.svelte';
  import EntryCardGrid from '#lib/content/EntryCardGrid.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { ArrowRight } from '@lucide/svelte';
  let { data } = $props();
</script>

<svelte:head>
  <title>{data.entry.meta.title}</title>
</svelte:head>

<ContentEntry entry={data.entry} home />

{#snippet recent(heading, collection, name, entries)}
  <section class="recent" aria-labelledby={`recent-${collection}`}>
    <header class="recent-heading">
      <h2 id={`recent-${collection}`}>{heading}</h2>
      <Button href={`/${collection}/`} variant="outline" data-sveltekit-reload>See all {name} <ArrowRight aria-hidden="true" /></Button>
    </header>
    {#if entries.length}
      <EntryCardGrid {entries} {collection} heading="h3" label={heading} />
    {:else}
      <p class="text-sm text-muted-foreground">No published {name} yet.</p>
    {/if}
  </section>
{/snippet}

{@render recent('Recent Projects', 'projects', 'projects', data.recentProjects)}
{@render recent('Recent Posts', 'articles', 'posts', data.recentPosts)}

<style>
  .recent { max-width: 85rem; margin-top: clamp(2rem, 5vw, 4rem); border-top: 1px solid var(--border); padding-top: 1rem; }
  .recent-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; margin-bottom: 1rem; }
  .recent-heading h2 { font-family: var(--font-heading); font-size: clamp(1.4rem, 3vw, 1.9rem); font-weight: 650; }
</style>
