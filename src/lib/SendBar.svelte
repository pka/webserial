<script>
  let { connected, onsend } = $props();

  let input = $state('');

  /** @param {SubmitEvent} e */
  async function submit(e) {
    e.preventDefault();
    if (await onsend(input)) input = '';
  }
</script>

<form class="sendbar" onsubmit={submit}>
  <input
    type="text"
    bind:value={input}
    placeholder={connected ? 'Type a command and press Enter…' : 'Not connected'}
    disabled={!connected}
    autocomplete="off"
    spellcheck="false"
  />
  <button type="submit" disabled={!connected}>Send</button>
</form>

<style>
  .sendbar {
    display: flex;
    gap: 8px;
    padding: 8px 12px;
    background: var(--panel);
    border-top: 1px solid var(--border);
  }

  input {
    flex: 1;
    font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace;
  }
</style>
