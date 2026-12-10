<script>
  import { fields, linkFields, aboutFields, webUrl } from './model.js';

  let { entry, home = false, about = false, reading = false } = $props();
  let headline = $derived(entry.meta.coverTitle?.trim() || entry.meta.title);
  let details = $derived(Object.entries(fields).filter(([key]) => key !== 'overview' && entry.meta[key]));
  let profile = $derived(about && (Boolean(entry.meta.photo) || socials.length > 0));
  let socials = $derived([
    ...['email', 'github', 'linkedin', 'handshake', 'discord'].flatMap((key) => entry.meta[key] ? [{
      label: aboutFields[key], url: key === 'email' ? 'mailto:' + entry.meta[key] : webUrl(entry.meta[key], true), value: entry.meta[key]
    }] : []),
    ...(entry.meta.socials || [])
  ]);
</script>

{#snippet entryDetails()}
  <aside class="entry-details" aria-label="Entry details">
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
{/snippet}

{#snippet articleBody()}
  <div class="article-content" class:reading-prose={reading || entry.meta.format === 'quarto'}>{@html entry.html}</div>
{/snippet}

<div class:with-sidebar={!reading && (profile || details.length > 0)} class:profile-layout={about}
  class:reading-layout={reading} class="entry-layout">
  <article class="min-w-0">
    {#if reading}
      <header class="reading-header">
        <h1 class="entry-title">{headline}</h1>
        {#if entry.meta.overview}<p class="reading-subtitle">{entry.meta.overview}</p>{/if}
        {#if entry.meta.date}<time datetime={entry.meta.date}>{entry.meta.date}</time>{/if}
      </header>
    {:else}
      <h1 class={home ? 'entry-title landing-title' : 'entry-title'}>{headline}</h1>
    {/if}
    {#if entry.meta.cover}
      <figure class="reading-cover">
        <img src={entry.meta.cover} alt={entry.meta.coverAlt || ''} fetchpriority="high" />
      </figure>
    {/if}
    {#if !reading && entry.meta.overview}
      <section class="entry-overview" aria-label="Overview">
        <h2>Overview</h2>
        <p>{entry.meta.overview}</p>
      </section>
    {/if}
    {#if reading}
      <div class="reading-body">
        {#if details.length}{@render entryDetails()}{/if}
        {@render articleBody()}
      </div>
    {:else}
      {@render articleBody()}
    {/if}
  </article>
  {#if profile}
    <aside class="profile-sidebar" aria-label="Profile and links">
      {#if entry.meta.photo}
        <img src={entry.meta.photo} alt="Isaiah Pettingill" width="88" height="88" class="profile-photo" />
      {/if}
      {#if socials.length}
        <h2>Find me online</h2>
        <ul>
          {#each socials as { label, url, value }}
            <li>
              {#if url}
                <a href={url}><span>{label}</span><span aria-hidden="true">↗</span></a>
              {:else}
                <span class="profile-handle">{label} · {value}</span>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </aside>
  {/if}
  {#if !reading && details.length}
    {@render entryDetails()}
  {/if}
</div>
