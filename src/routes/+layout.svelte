<script>
  import { page } from '$app/state';
  import { asset, resolve } from '$app/paths';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Egg } from '@lucide/svelte';
  import { siGithub } from 'simple-icons';
  import '../app.css';

  const year = new Date().getUTCFullYear();

  let { children, data } = $props();
  let navigation = $derived(data?.navigation ?? { header: [], footer: [] });

  function closeMenu(event) {
    const menu = event.currentTarget.closest('details');
    if (menu) menu.open = false;
  }

  function isCurrent(href) {
    return href.startsWith('/') && page.url.pathname.replace(/\/$/, '') === href.replace(/\/$/, '');
  }
</script>

{#snippet headerLinks()}
      {#each navigation.header as { label, href, icon }}
        {#if icon === 'github'}
          <Button variant="outline" size="sm" {href} onclick={closeMenu}><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={siGithub.path} /></svg> {label} <span aria-hidden="true">↗</span></Button>
        {:else}
          <a
            {href}
            onclick={closeMenu}
            aria-current={isCurrent(href) ? 'page' : undefined}
            class="underline-offset-4 hover:underline aria-[current=page]:text-primary aria-[current=page]:underline"
          >{label}</a>
        {/if}
      {/each}
{/snippet}

{#if page.route.id === '/easter-eggs'}
  {@render children()}
{:else}
<a href="#content" class="sr-only focus:not-sr-only focus:absolute focus:p-3">Skip to content</a>
<header class="shrink-0 border-b border-border">
  <div class="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-8">
    <a class="inline-flex items-center gap-2 font-heading font-semibold tracking-tight hover:text-primary" href={resolve('/')} aria-label="Isaiah Pettingill — Home" aria-current={isCurrent('/') ? 'page' : undefined}>
      <img src={asset('/favicon.png')} alt="" width="28" height="28" class="shrink-0 rounded-sm" />
      Isaiah Pettingill
    </a>
    <nav aria-label="Main" class="desktop-navigation flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      {@render headerLinks()}
    </nav>
    {#if navigation.header.length}
      <details class="mobile-navigation">
        <summary>Menu</summary>
        <nav aria-label="Mobile navigation">
          {@render headerLinks()}
        </nav>
      </details>
    {/if}
  </div>
</header>

<main id="content" class="mx-auto w-full max-w-[1920px] flex-1 px-5 pt-6 pb-20 sm:px-8 sm:pt-8 sm:pb-28">
  {@render children()}
</main>

<footer class="border-t border-border">
  {#if navigation.footer.length}
    <nav aria-label="Footer" class="footer-links mx-auto max-w-[1920px] px-5 pt-6 pb-3 sm:px-8">
      {#each navigation.footer as section}
        <section>
          <h2 class="mb-2 font-heading font-semibold">{section.title}</h2>
          <ul class="grid gap-2 text-sm">
            {#each section.links as { label, href }}
              <li><a class="underline-offset-4 hover:text-primary hover:underline" {href}>{label}</a></li>
            {/each}
          </ul>
        </section>
      {/each}
    </nav>
  {/if}
  <div class="mx-auto flex max-w-[1920px] items-center justify-between gap-4 px-5 py-4 text-xs sm:px-8">
    <p>© {year} Isaiah Pettingill. All rights reserved.</p>
    <a class="easter-egg" href={resolve('/easter-eggs/')} aria-label="Easter eggs"><Egg size={22} /></a>
  </div>
</footer>
{/if}

<style>
  .mobile-navigation { display: none; }
  .mobile-navigation summary {
    cursor: pointer;
    border: 1px solid var(--border);
    padding: .55rem .75rem;
    min-height: 2.75rem;
    font-size: .85rem;
  }
  .mobile-navigation nav { display: grid; gap: .25rem; padding-top: .5rem; font-size: .9rem; }
  .mobile-navigation nav :global(a) { min-height: 2.75rem; display: flex; align-items: center; }
  @media (max-width: 699px) {
    .desktop-navigation { display: none; }
    .mobile-navigation { display: block; }
    .mobile-navigation[open] { width: 100%; }
    .mobile-navigation[open] summary { width: fit-content; margin-left: auto; }
  }

  .footer-links {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
    gap: 1.5rem;
  }

  .easter-egg {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    color: white;
    opacity: 0;
    border-radius: .4rem;
    background: linear-gradient(110deg, #c23981, #7954d7, #228083, #af6228, #c23981);
    background-size: 300% 100%;
  }
  .easter-egg:is(:hover, :focus-visible) {
    opacity: 1;
    animation: egg-colors 2s linear infinite alternate;
  }
  @keyframes egg-colors { to { background-position: 100% 50%; } }
  @media (prefers-reduced-motion: reduce) {
    .easter-egg:is(:hover, :focus-visible) { animation: none; }
  }
</style>
