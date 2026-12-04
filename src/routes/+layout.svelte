<script>
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Egg } from '@lucide/svelte';
  import { siGithub } from 'simple-icons';
  import '../app.css';

  const year = new Date().getUTCFullYear();

  let { children } = $props();

  const navigation = [
    { label: 'About', route: '/about' },
    { label: 'Articles', route: '/articles' },
    { label: 'Projects', route: '/projects' },
    { label: 'Contact', route: '/contact' }
  ];
</script>

{#if page.route.id === '/easter-eggs'}
  {@render children()}
{:else}
<a href="#content" class="sr-only focus:not-sr-only focus:absolute focus:p-3">Skip to content</a>
<header class="shrink-0 border-b border-border">
  <div class="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-8">
    <a class="font-heading font-semibold tracking-tight hover:text-primary" href={resolve('/')}>Isaiah Pettingill</a>
    <nav aria-label="Main" class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      {#each navigation as { label, route } (route)}
        <a
          href={resolve(`${route}/`)}
          aria-current={page.route.id === route ? 'page' : undefined}
          class="underline-offset-4 hover:underline aria-[current=page]:text-primary aria-[current=page]:underline"
        >{label}</a>
      {/each}
      <Button variant="outline" size="sm" href="https://github.com/isaiahpettingill"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={siGithub.path} /></svg> GitHub <span aria-hidden="true">↗</span></Button>
    </nav>
  </div>
</header>

<main id="content" class="mx-auto w-full max-w-[1920px] flex-1 px-5 pt-6 pb-20 sm:px-8 sm:pt-8 sm:pb-28">
  {@render children()}
</main>

<footer class="border-t border-border">
  <div class="mx-auto flex max-w-[1920px] items-center justify-between gap-4 px-5 py-4 text-xs sm:px-8">
    <p>© {year} Isaiah Pettingill. All rights reserved.</p>
    <a class="easter-egg" href={resolve('/easter-eggs/')} aria-label="Easter eggs"><Egg size={22} /></a>
  </div>
</footer>
{/if}

<style>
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
