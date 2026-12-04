<script>
  import { fields, linkFields, aboutFields, webUrl } from './model.js';

  let { entry, home = false, about = false } = $props();
  let details = $derived(Object.entries(fields).filter(([key]) => key !== 'overview' && entry.meta[key]));
  let profile = $derived(about && (Boolean(entry.meta.photo) || socials.length > 0));
  let socials = $derived([
    ...['email', 'linkedin', 'handshake', 'discord'].flatMap((key) => entry.meta[key] ? [{
      label: aboutFields[key], url: key === 'email' ? 'mailto:' + entry.meta[key] : webUrl(entry.meta[key], true), value: entry.meta[key]
    }] : []),
    ...(entry.meta.socials || [])
  ]);
</script>

<div class:with-sidebar={profile || details.length > 0} class:profile-layout={about} class="entry-layout">
  <article class="min-w-0">
    <h1 class={home ? 'entry-title landing-title' : 'entry-title'}>{entry.meta.title}</h1>
    {#if entry.meta.overview}
      <section class="entry-overview" aria-label="Overview">
        <h2>Overview</h2>
        <p>{entry.meta.overview}</p>
      </section>
    {/if}
    <div class="article-content">{@html entry.html}</div>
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
