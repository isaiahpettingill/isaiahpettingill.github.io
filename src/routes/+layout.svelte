<script>
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { Button } from '$lib/components/ui/button';
  import '../app.css';

  let { children } = $props();

  const navigation = [
    { label: 'About', route: '/about' },
    { label: 'Projects', route: '/projects' },
    { label: 'Contact', route: '/contact' }
  ];
</script>

<a href="#content" class="sr-only focus:not-sr-only focus:absolute focus:p-3">Skip to content</a>
<header class="border-b border-border">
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
      <Button variant="outline" size="sm" href="https://github.com/isaiahpettingill">GitHub <span aria-hidden="true">↗</span></Button>
    </nav>
  </div>
</header>

<main id="content" class="mx-auto w-full max-w-[1920px] px-5 pt-6 pb-20 sm:px-8 sm:pt-8 sm:pb-28">
  {@render children()}
</main>
