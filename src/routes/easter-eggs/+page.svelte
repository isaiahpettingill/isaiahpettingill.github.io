<script>
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';

  let prompt;
  let command = $state('');
  let response = $state('');

  onMount(() => prompt.focus());

  function run(event) {
    event.preventDefault();
    const input = command.trim();
    if (!input) return;
    if (input.toUpperCase() === 'EXIT') {
      goto(resolve('/'));
      return;
    }
    response = `C:\\>${input}\nBad command or file name`;
    command = '';
  }
</script>

<svelte:head><title>VirtualXT</title></svelte:head>

<main class="min-h-screen bg-black p-5 text-base text-[#d1d1d1] sm:p-8">
  {#if response}<p class="mb-2 whitespace-pre-wrap" aria-live="polite">{response}</p>{/if}
  <form class="flex items-baseline" onsubmit={run}>
    <label for="command">C:\&gt;</label>
    <input id="command" aria-label="DOS command" class="min-w-0 flex-1 bg-transparent outline-none" bind:this={prompt} bind:value={command} autocomplete="off" spellcheck="false" />
  </form>
</main>
