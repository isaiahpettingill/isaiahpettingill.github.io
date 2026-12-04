<script>
  let { navigation = $bindable(), dirty = $bindable(false), disabled, writesLocked, save, routes } = $props();

  function addLink(list) {
    list.push({ label: '', href: '' });
    dirty = true;
  }

  function remove(list, index) {
    list.splice(index, 1);
    dirty = true;
  }

  function move(list, index, offset) {
    const [item] = list.splice(index, 1);
    list.splice(index + offset, 0, item);
    dirty = true;
  }
</script>

{#snippet links(list, header = false)}
  <div class="navigation-links">
    {#each list as link, index}
      <div class="navigation-link">
        <label>Label<input bind:value={link.label} /></label>
        <label>URL or site route<input list="site-routes" placeholder="/about/ or https://…" bind:value={link.href} /></label>
        {#if header}
          <label>Icon
            <select bind:value={link.icon}>
              <option value="">None</option>
              <option value="github">GitHub</option>
            </select>
          </label>
        {/if}
        <div class="toolbar">
          <button disabled={index === 0} onclick={() => move(list, index, -1)} aria-label="Move link up">↑</button>
          <button disabled={index === list.length - 1} onclick={() => move(list, index, 1)} aria-label="Move link down">↓</button>
          <button onclick={() => remove(list, index)}>Remove link</button>
        </div>
      </div>
    {/each}
    <button onclick={() => addLink(list)}>Add link</button>
  </div>
{/snippet}

<fieldset class="navigation-editor" {disabled} oninput={() => dirty = true}>
  <h1>Site navigation</h1>
  <datalist id="site-routes">
    {#each routes as { href, label }}<option value={href}>{label}</option>{/each}
  </datalist>
  <section>
    <h2>Header links</h2>
    {@render links(navigation.header, true)}
  </section>
  <section>
    <h2>Footer columns</h2>
    {#each navigation.footer as column, index}
      <section class="navigation-column" aria-label={'Footer column ' + (index + 1)}>
        <label>Column heading<input bind:value={column.title} /></label>
        {@render links(column.links)}
        <div class="toolbar">
          <button disabled={index === 0} onclick={() => move(navigation.footer, index, -1)} aria-label="Move column left">←</button>
          <button disabled={index === navigation.footer.length - 1} onclick={() => move(navigation.footer, index, 1)} aria-label="Move column right">→</button>
          <button onclick={() => remove(navigation.footer, index)}>Remove column</button>
        </div>
      </section>
    {/each}
    <button onclick={() => { navigation.footer.push({ title: '', links: [] }); dirty = true; }}>Add footer column</button>
  </section>
  <button class="primary" disabled={writesLocked} onclick={save}>Save navigation</button>
</fieldset>
