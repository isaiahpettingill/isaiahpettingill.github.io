<script>
  import { fields, linkFields, aboutFields, webUrl } from './model.js';

  let { entry, home = false, about = false } = $props();
  let details = $derived(Object.entries(fields).filter(([key]) => key !== 'overview' && entry.meta[key]));
  let socials = $derived([
    ...['email', 'linkedin', 'handshake', 'discord'].flatMap((key) => entry.meta[key] ? [{
      label: aboutFields[key], url: key === 'email' ? 'mailto:' + entry.meta[key] : webUrl(entry.meta[key], true), value: entry.meta[key]
    }] : []),
    ...(entry.meta.socials || [])
  ]);
</script>

<h1 class={home ? 'font-heading text-5xl leading-tight font-semibold tracking-tight sm:text-7xl' : 'font-heading text-4xl font-semibold tracking-tight sm:text-5xl'}>{entry.meta.title}</h1>

<div class:with-sidebar={details.length > 0} class="entry-layout">
  <div class="min-w-0">
    {#if about && (entry.meta.photo || socials.length)}
      <div class="mb-8 flex flex-wrap items-center gap-6">
        {#if entry.meta.photo}
          <img src={entry.meta.photo} alt="Isaiah Pettingill" width="112" height="112" class="size-28 rounded-full object-cover" />
        {/if}
        {#if socials.length}
          <ul class="flex flex-wrap gap-x-5 gap-y-3 text-sm">
            {#each socials as { label, url, value }}
              <li>
                {#if url}<a class="text-primary hover:underline" href={url}>{label}</a>
                {:else}{label} · {value}{/if}
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}
    {#if entry.meta.overview}
      <section class="entry-overview" aria-label="Overview">
        <h2>Overview</h2>
        <p>{entry.meta.overview}</p>
      </section>
    {/if}
    <div class="article-content">{@html entry.html}</div>
  </div>
  {#if details.length}
    <aside class="entry-details" aria-label="Article details">
      <dl>
        {#each details as [key, label]}
          <dt>{label}</dt>
          <dd>
            {#if linkFields.includes(key)}
              <a href={entry.meta[key]}>{entry.meta[key].replace(/^https?:\/\//, '')} ↗</a>
            {:else}
              {entry.meta[key]}
            {/if}
          </dd>
        {/each}
      </dl>
    </aside>
  {/if}
</div>
