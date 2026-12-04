<script>
  import ContentEntry from '#lib/content/ContentEntry.svelte';
  let { data } = $props();
</script>

<svelte:head>
  <title>{data.entry.meta.title}</title>
</svelte:head>

<ContentEntry entry={data.entry} home />
