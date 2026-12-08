<script>
  import favicon from '../cms-favicon.png';
  import App from '../../App.svelte';
  import '../../cms.css';

  let { children } = $props();
</script>

<svelte:head>
  <title>Portfolio CMS</title>
  <link rel="icon" type="image/png" sizes="64x64" href={favicon} />
</svelte:head>

<App />
{@render children()}
