<script>
  import { ArrowRight, FileText, Folder } from '@lucide/svelte';

  let { entries, collection, heading = 'h2', label } = $props();
  let kind = $derived(collection === 'projects' ? 'Project' : 'Article');
  let Icon = $derived(collection === 'projects' ? Folder : FileText);
</script>

<ul class="card-grid" aria-label={label}>
  {#each entries as item (item.slug)}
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
          <svelte:element this={heading} class="card-title">{item.meta.title}</svelte:element>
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

<style>
  .card-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  @media (min-width: 40rem) { .card-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (min-width: 65rem) { .card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  .entry-card { display: flex; flex-direction: column; height: 100%; border: 1px solid var(--border); background: var(--card); }
  .entry-card:hover, .entry-card:focus-visible { border-color: var(--primary); }
  .entry-card:hover .card-title, .entry-card:focus-visible .card-title { color: var(--primary); }
  .card-cover { position: relative; display: grid; place-items: center; aspect-ratio: 16 / 9; background: linear-gradient(150deg, var(--muted), color-mix(in oklch, var(--primary) 14%, var(--background))); color: var(--primary); overflow: hidden; border-bottom: 1px solid var(--border); }
  .card-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .card-cover img[hidden] { display: none; }
  .card-body { position: relative; display: grid; gap: .5rem; align-content: start; padding: 1rem 2.6rem 1.1rem 1rem; overflow-wrap: anywhere; }
  .card-body .card-title { font-family: var(--font-heading); font-size: 1.17rem; font-weight: 650; line-height: 1.35; }
  .card-summary { font-size: .875rem; line-height: 1.55; }
  .card-type, .card-categories { color: var(--muted-foreground); font-size: .8rem; }
  .card-arrow { position: absolute; inset-inline-end: 1rem; top: 1.1rem; color: var(--primary); }
</style>
