<script>
  import initialCommands from '../commands.json';

  /** @typedef {{ name: string, text: string }} Command */

  /**
   * `onsend` sends one command line; the caller appends the EOL setting.
   * @type {{ connected: boolean, onsend: (text: string) => Promise<boolean> }}
   */
  let { connected, onsend } = $props();

  const STORAGE_KEY = 'commands';
  /** Pause between lines, so the receiver can process each command. */
  const LINE_DELAY_MS = 100;

  /** @returns {Command[]} */
  function loadCommands() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (Array.isArray(saved)) return saved;
    } catch {}
    return structuredClone(initialCommands);
  }

  let input = $state('');
  let expanded = $state(localStorage.getItem('commands-expanded') === 'true');
  $effect(() => {
    localStorage.setItem('commands-expanded', String(expanded));
  });
  /** @type {Command[]} */
  let commands = $state(loadCommands());
  let script = $state('');
  let name = $state('');
  let selected = $state('');
  let sending = $state(false);

  let byName = $derived(commands.toSorted((a, b) => a.name.localeCompare(b.name)));

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(commands));
  }

  /** Removes `#` comments and empty lines. @param {string} text */
  function commandLines(text) {
    return text
      .split(/\r?\n/)
      .map((line) => line.replace(/#.*/, '').trim())
      .filter(Boolean);
  }

  let lineCount = $derived(commandLines(script).length);

  /** @param {SubmitEvent} e */
  async function submit(e) {
    e.preventDefault();
    if (expanded) return sendScript();
    if (await onsend(input)) input = '';
  }

  async function sendScript() {
    const lines = commandLines(script);
    if (!lines.length) return;
    sending = true;
    try {
      for (let i = 0; i < lines.length; i++) {
        if (!(await onsend(lines[i]))) return;
        if (i < lines.length - 1) await new Promise((r) => setTimeout(r, LINE_DELAY_MS));
      }
    } finally {
      sending = false;
    }
  }

  function select() {
    const cmd = commands.find((c) => c.name === selected);
    if (!cmd) return;
    script = cmd.text;
    name = cmd.name;
  }

  function save() {
    const n = name.trim();
    if (!n) return;
    const existing = commands.find((c) => c.name === n);
    if (existing && !confirm(`Replace the stored command "${n}"?`)) return;
    if (existing) existing.text = script;
    else commands.push({ name: n, text: script });
    selected = n;
    persist();
  }

  function remove() {
    if (!selected || !confirm(`Delete the stored command "${selected}"?`)) return;
    commands = commands.filter((c) => c.name !== selected);
    selected = '';
    persist();
  }

</script>

{#snippet buttons()}
  <button type="submit" class="primary" disabled={!connected || sending || (expanded && !lineCount)}>
    {sending ? 'Sending…' : 'Send'}
  </button>
  <button type="button" class="toggle" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>Commands</button>
{/snippet}

<form class="sendbar" class:expanded onsubmit={submit}>
  {#if expanded}
    <div class="editor">
      <select size="8" bind:value={selected} onchange={select} aria-label="Stored commands">
        {#each byName as c (c.name)}<option value={c.name}>{c.name}</option>{/each}
      </select>
      <textarea
        bind:value={script}
        placeholder="One command per line. Text after # is a comment and isn't sent."
        spellcheck="false"
        aria-label="Commands"
      ></textarea>
    </div>
    <div class="row">
      <button type="button" class="delete" onclick={remove} disabled={!selected}>Delete</button>
      <input type="text" bind:value={name} placeholder="Name" spellcheck="false" aria-label="Command name" />
      <button type="button" onclick={save} disabled={!name.trim() || !script.trim()}>Save</button>

      {@render buttons()}
    </div>
  {:else}
    <div class="row">
      <input
        type="text"
        bind:value={input}
        placeholder={connected ? 'Type a command and press Enter…' : 'Not connected'}
        disabled={!connected}
        autocomplete="off"
        spellcheck="false"
        class="line"
      />
      {@render buttons()}
    </div>
  {/if}
</form>

<style>
  .sendbar {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 12px;
    background: var(--panel);
    border-top: 1px solid var(--border);
  }

  /* Expanded: share the height equally with the terminal. */
  .sendbar.expanded {
    flex: 1;
    min-height: 0;
  }

  .line { font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace; }

  button.primary { background: var(--primary); border-color: var(--primary); color: #fff; }

  /* Same look as the Settings toggle in the settings bar. */
  .toggle {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 4px 0;
    border: none;
    background: none;
    color: var(--muted);
    white-space: nowrap;
  }

  .toggle::before { content: '▸'; }
  .toggle[aria-expanded='true']::before { content: '▾'; }
  .toggle:hover:not(:disabled) { color: var(--text); }

  .editor {
    flex: 1;
    display: flex;
    gap: 8px;
    min-width: 0;
    min-height: 0;
  }

  .editor select {
    width: 220px;
    flex-shrink: 0;
    font: inherit;
    font-size: 13px;
  }

  /* The Delete button sits under the list and matches its width. */
  .delete { width: 220px; flex-shrink: 0; }

  textarea {
    flex: 1;
    min-height: 0;
    resize: none;
    padding: 6px 8px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace;
    font-size: 13px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .row input { flex: 1; min-width: 0; }

</style>
