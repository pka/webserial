<script>
  const BAUD_RATES = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600];
  const EOLS = [
    { label: 'None', value: '' },
    { label: 'LF (\\n)', value: '\n' },
    { label: 'CR (\\r)', value: '\r' },
    { label: 'CR+LF (\\r\\n)', value: '\r\n' },
  ];
  const MAX_CHARS = 200_000;
  const supported = 'serial' in navigator;
  const encoder = new TextEncoder();

  let baudRate = $state(115200);
  let dataBits = $state(8);
  let stopBits = $state(1);
  let parity = $state('none');
  let flowControl = $state('none');
  let eol = $state('\r\n');
  let autoscroll = $state(true);

  let port = $state.raw(null);
  let busy = $state(false);
  let status = $state(supported ? 'Disconnected' : 'Web Serial API not supported. Use a Chromium-based desktop browser (Chrome, Edge, Opera).');
  let output = $state('');
  let input = $state('');
  let termEl;

  let connected = $derived(port !== null);
  let display = $derived(output.replace(/\r\n?/g, '\n'));

  let reader = null;
  let keepReading = false;
  let readLoopPromise = null;

  $effect(() => {
    display;
    if (autoscroll && termEl) termEl.scrollTop = termEl.scrollHeight;
  });

  function append(text) {
    output += text;
    if (output.length > MAX_CHARS) output = output.slice(-MAX_CHARS);
  }

  async function readLoop(p) {
    const decoder = new TextDecoder();
    while (keepReading && p.readable) {
      reader = p.readable.getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) append(decoder.decode(value, { stream: true }));
        }
      } catch (e) {
        if (keepReading) append(`\n[read error: ${e.message}]\n`);
      } finally {
        reader.releaseLock();
        reader = null;
      }
    }
  }

  async function connect() {
    busy = true;
    try {
      const p = await navigator.serial.requestPort();
      await p.open({
        baudRate: Number(baudRate),
        dataBits: Number(dataBits),
        stopBits: Number(stopBits),
        parity,
        flowControl,
      });
      port = p;
      keepReading = true;
      const info = p.getInfo();
      const id = info.usbVendorId != null
        ? ` (VID ${info.usbVendorId.toString(16).padStart(4, '0')}:PID ${info.usbProductId.toString(16).padStart(4, '0')})`
        : '';
      status = `Connected @ ${baudRate} ${dataBits}${parity[0].toUpperCase()}${stopBits}${id}`;
      readLoopPromise = readLoop(p);
      // Device unplugged or fatal error: clean up.
      readLoopPromise.then(() => { if (keepReading) disconnect('Device lost'); });
    } catch (e) {
      if (e.name !== 'NotFoundError') status = `Error: ${e.message}`;
    } finally {
      busy = false;
    }
  }

  async function disconnect(reason = 'Disconnected') {
    if (!port) return;
    busy = true;
    keepReading = false;
    try { await reader?.cancel(); } catch {}
    try { await readLoopPromise; } catch {}
    try { await port.close(); } catch {}
    port = null;
    readLoopPromise = null;
    status = reason;
    busy = false;
  }

  async function send(e) {
    e.preventDefault();
    if (!port?.writable) return;
    const writer = port.writable.getWriter();
    try {
      await writer.write(encoder.encode(input + eol));
      input = '';
    } catch (err) {
      status = `Write error: ${err.message}`;
    } finally {
      writer.releaseLock();
    }
  }
</script>

<header class="settings">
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

  {#if connected}
    <button class="danger" onclick={() => disconnect()} disabled={busy}>Disconnect</button>
  {:else}
    <button class="primary" onclick={connect} disabled={busy || !supported}>Connect</button>
  {/if}

  <label class="check"><input type="checkbox" bind:checked={autoscroll} /> Autoscroll</label>
  <button onclick={() => (output = '')}>Clear</button>

  <span class="status" class:ok={connected}>{status}</span>
</header>

<pre class="terminal" bind:this={termEl}>{display}</pre>

<form class="sendbar" onsubmit={send}>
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
