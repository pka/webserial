<script>
  const BAUD_RATES = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600];
  const EOLS = [
    { label: 'None', value: '' },
    { label: 'LF', value: '\n' },
    { label: 'CR', value: '\r' },
    { label: 'CR+LF', value: '\r\n' },
  ];

  let {
    view = $bindable('terminal'),
    baudRate = $bindable(),
    dataBits = $bindable(),
    stopBits = $bindable(),
    parity = $bindable(),
    flowControl = $bindable(),
    eol = $bindable(),
    autoscroll = $bindable(),
    cutBinary = $bindable(),
    connected,
    busy,
    supported,
    status,
    onconnect,
    ondisconnect,
    onclear,
  } = $props();

  let open = $state(false);

  let summary = $derived(
    `${baudRate} ${dataBits}${String(parity)[0].toUpperCase()}${stopBits}${flowControl === 'hardware' ? ' RTS/CTS' : ''}`
  );
</script>

<header class="settings">
  <div class="row">
    <div class="switch" role="group" aria-label="View">
      <button aria-pressed={view === 'terminal'} onclick={() => (view = 'terminal')}>Terminal</button>
      <button aria-pressed={view === 'map'} onclick={() => (view = 'map')}>Map</button>
    </div>

    {#if connected}
      <button class="danger" onclick={ondisconnect} disabled={busy}>Disconnect</button>
    {:else}
      <button class="primary" onclick={onconnect} disabled={busy || !supported}>Connect</button>
    {/if}

    <label class="check"><input type="checkbox" bind:checked={autoscroll} /> Autoscroll</label>
    <button onclick={onclear}>Clear</button>

    <button class="toggle" aria-expanded={open} aria-controls="serial-settings" onclick={() => (open = !open)}>
      Settings{#if !open}<span class="hint">{summary}</span>{/if}
    </button>

    <span class="status" class:ok={connected}>{status}</span>
  </div>

  {#if open}
    <div class="row" id="serial-settings">
      <label>Baud
        <select bind:value={baudRate} disabled={connected}>
          {#each BAUD_RATES as b}<option value={b}>{b}</option>{/each}
        </select>
      </label>
      <label>Data
        <select bind:value={dataBits} disabled={connected}>
          <option value={7}>7</option>
          <option value={8}>8</option>
        </select>
      </label>
      <label>Parity
        <select bind:value={parity} disabled={connected}>
          <option value="none">None</option>
          <option value="even">Even</option>
          <option value="odd">Odd</option>
        </select>
      </label>
      <label>Stop
        <select bind:value={stopBits} disabled={connected}>
          <option value={1}>1</option>
          <option value={2}>2</option>
        </select>
      </label>
      <label>Flow
        <select bind:value={flowControl} disabled={connected}>
          <option value="none">None</option>
          <option value="hardware">RTS/CTS</option>
        </select>
      </label>
      <label>EOL
        <select bind:value={eol}>
          {#each EOLS as o}<option value={o.value}>{o.label}</option>{/each}
        </select>
      </label>
    
      <label class="check" title="Cut lines containing binary data at the right edge instead of wrapping them">
        <input type="checkbox" bind:checked={cutBinary} /> Cut binary
      </label>
    </div>
  {/if}
</header>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 12px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }

  .switch { display: flex; }

  .switch button { border-radius: 0; }
  .switch button:first-child { border-radius: 4px 0 0 4px; }
  .switch button:last-child { border-radius: 0 4px 4px 0; border-left: none; }
  .switch button[aria-pressed='true'] { background: var(--border); color: var(--text); }
  .switch button[aria-pressed='false'] { color: var(--muted); }

  .toggle {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 4px 0;
    border: none;
    background: none;
    color: var(--muted);
  }

  .toggle::before { content: '▸'; }
  .toggle[aria-expanded='true']::before { content: '▾'; }
  .toggle:hover:not(:disabled) { color: var(--text); }

  .hint {
    font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace;
    font-size: 12px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
  }

  button.primary { background: var(--primary); border-color: var(--primary); color: #fff; }
  button.danger { background: var(--danger); border-color: var(--danger); color: #fff; }

  .status { margin-left: auto; color: var(--muted); }
  .status.ok { color: var(--ok); }
</style>
