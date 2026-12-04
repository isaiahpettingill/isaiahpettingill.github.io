<script>
  import ContentIndex from '#lib/content/ContentIndex.svelte';
  let { data } = $props();
</script>

<svelte:head>
  <title>{data.entry.meta.title} · Isaiah Pettingill</title>
</svelte:head>

<ContentIndex entry={data.entry} entries={data.entries} searchIndex={data.searchIndex} collection="articles" />
