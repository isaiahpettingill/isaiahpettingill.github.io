<script>
  import { version } from '$app/env';
  import { page, updated } from '$app/state';
  import { onMount } from 'svelte';
  import { asset, resolve } from '$app/paths';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Egg, Moon, Sun } from '@lucide/svelte';
  import { siGithub } from 'simple-icons';
  import '../app.css';

  const year = new Date().getUTCFullYear();

  let { children, data } = $props();
  let navigation = $derived(data?.navigation ?? { header: [], footer: [] });
  let dark = $state(false);
  let preference;
  const listingRoutes = new Set(['/', '/articles', '/projects']);

  function isListing(href) {
    return listingRoutes.has(href.replace(/\/$/, '') || '/');
  }

  // Pages can publish the version marker before its edge cache serves newer HTML.
  $effect(() => {
    if (!updated.current || !isListing(page.url.pathname)) return;
    const url = location.href;
    const controller = new AbortController();
    let checking = false;
    async function refreshListing() {
      if (checking || document.hidden || location.href !== url) return;
      checking = true;
      try {
        const response = await fetch(url, { cache: 'reload', signal: controller.signal });
        if (!response.ok) return;
        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
        const deployed = html.querySelector('meta[name="portfolio-build"]')?.getAttribute('content');
        if (deployed && deployed !== version && !controller.signal.aborted && !document.hidden && location.href === url) {
          location.reload();
        }
      } catch {
        // Keep the current page when offline or when a deployment is still propagating.
      } finally {
        checking = false;
      }
    }
    void refreshListing();
    const retry = window.setInterval(refreshListing, 15_000);
    document.addEventListener('visibilitychange', refreshListing);
    return () => {
      controller.abort();
      window.clearInterval(retry);
      document.removeEventListener('visibilitychange', refreshListing);
    };
  });

  function applyTheme(value) {
    dark = value;
    document.documentElement.classList.toggle('dark', value);
    document.documentElement.classList.toggle('light', !value);
  }

  onMount(() => {
    void updated.check();
    try { preference = localStorage.getItem('portfolio-theme'); } catch {}
    const system = matchMedia('(prefers-color-scheme: dark)');
    const sync = () => applyTheme(preference === 'dark' || (preference !== 'light' && system.matches));
    sync();
    system.addEventListener('change', sync);
    return () => system.removeEventListener('change', sync);
  });

  function toggleTheme() {
    const next = !dark;
    preference = next ? 'dark' : 'light';
    applyTheme(next);
    try { localStorage.setItem('portfolio-theme', preference); } catch {}
  }

  function closeMenu(event) {
    const menu = event.currentTarget.closest('details');
    if (menu) menu.open = false;
  }

  function isCurrent(href) {
    return href.startsWith('/') && page.url.pathname.replace(/\/$/, '') === href.replace(/\/$/, '');
  }
</script>

<svelte:head>
  <meta name="portfolio-build" content={version} />
</svelte:head>

{#snippet headerLinks()}
      {#each navigation.header as { label, href, icon }}
        {#if icon === 'github'}
          <Button variant="outline" size="sm" {href} onclick={closeMenu}><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={siGithub.path} /></svg> {label} <span aria-hidden="true">↗</span></Button>
        {:else}
          <a
            {href}
            data-sveltekit-reload={isListing(href) ? '' : undefined}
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
<a href="#content" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-30 focus:bg-background focus:p-3">Skip to content</a>
<header class="site-header sticky top-0 z-20 shrink-0 border-b border-border bg-background">
  <div class="relative mx-auto flex max-w-[1920px] items-center gap-x-2 px-5 py-4 sm:gap-x-4 sm:px-8">
    <a class="mr-auto inline-flex min-w-0 items-center gap-2 font-heading font-semibold tracking-tight hover:text-primary" href={resolve('/')} data-sveltekit-reload aria-label="Isaiah Pettingill — Home" aria-current={isCurrent('/') ? 'page' : undefined}>
      <img src={asset('/favicon.png')} alt="" width="32" height="32" class="shrink-0 rounded-full border border-border bg-white p-0.5" />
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
    <button type="button" class="theme-toggle" aria-label="Dark mode" aria-pressed={dark} title="Toggle light or dark mode" onclick={toggleTheme}>
      <span class="theme-moon"><Moon size={18} aria-hidden="true" /></span>
      <span class="theme-sun"><Sun size={18} aria-hidden="true" /></span>
    </button>
  </div>
</header>

<main id="content" class="site-content flex-1">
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
              <li><a class="underline-offset-4 hover:text-primary hover:underline" {href} data-sveltekit-reload={isListing(href) ? '' : undefined}>{label}</a></li>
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
  :global(html:has(.site-header)) { scroll-padding-top: 5.5rem; }
  .theme-toggle { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; flex: none; border: 1px solid var(--border); cursor: pointer; }
  .theme-toggle:hover { background: var(--muted); }
  .theme-toggle:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
  .theme-sun, :global(.dark) .theme-moon { display: none; }
  :global(.dark) .theme-sun { display: block; }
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
    .mobile-navigation nav {
      position: absolute;
      inset: 100% 0 auto;
      z-index: 2;
      padding: .5rem 1.25rem;
      background: var(--background);
      border-bottom: 1px solid var(--border);
    }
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
