<script>
  import { onMount } from 'svelte';
  import { GPS } from 'gps';
  import casters from '../ntrip-casters.json';
  import { DEFAULT_PROXY } from './ntrip.svelte.js';
  import Help from './Help.svelte';

  /**
   * @type {{
   *   ntrip: import('./ntrip.svelte.js').NtripClient,
   *   position?: { lat: number, lon: number } | null,
   *   serialConnected: boolean,
   *   forward?: boolean,
   * }}
   */
  let { ntrip, position = null, serialConnected, forward = $bindable(false) } = $props();

  /** Upper limit of entries in the list box; use the filter to narrow down. */
  const MAX_LIST = 300;
  const CARRIER = ['No carrier phase', 'L1', 'L1+L2'];
  const AUTH = { N: 'none', B: 'Basic', D: 'Digest' };

  const STORAGE_KEY = 'ntrip-settings';

  /**
   * @typedef {{
   *   presetIndex: number, host: string, port: number, proxyUrl: string, forward: boolean,
   *   mountpoint: string, rememberLogin: boolean,
   *   logins: Record<string, { username: string, password: string }>,
   * }} Settings
   */

  /** @returns {Partial<Settings>} */
  function loadSettings() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
    } catch {
      return {};
    }
  }

  const saved = loadSettings();
  /** Logins per caster host; kept for the session, stored only with "Remember login". @type {Settings['logins']} */
  const logins = saved.logins ?? {};
  let rememberLogin = $state(saved.rememberLogin ?? true);

  let presetIndex = $state(saved.presetIndex != null && casters[saved.presetIndex] ? saved.presetIndex : 0);
  const initialHost = saved.host || casters[0].host;
  let host = $state(initialHost);
  let port = $state(saved.port || casters[0].port);
  let proxyUrl = $state(saved.proxyUrl || DEFAULT_PROXY);
  let username = $state(logins[initialHost]?.username ?? '');
  let password = $state(logins[initialHost]?.password ?? '');
  let filter = $state('');
  let selectedName = $state('');
  /** Typed mountpoint name, used when no sourcetable is loaded. */
  let manualMount = $state(saved.mountpoint ?? '');
  if (saved.forward != null) forward = saved.forward;

  let preset = $derived(casters[presetIndex]);
  let connectMount = $derived(ntrip.streams.length ? selectedName : manualMount.trim());

  function credentials() {
    const user = username.trim();
    // RTK2Go ignores the password but expects one to be present.
    return user ? { username: user, password: password || 'none' } : {};
  }

  async function loadSourcetable() {
    const keep = connectMount;
    selectedName = '';
    await ntrip.loadSourcetable(proxyUrl.trim(), { host: host.trim(), port: Number(port), ...credentials() });
    // Re-select the previous mountpoint if this caster has it.
    if (keep && ntrip.streams.some((s) => s.mountpoint === keep)) selectedName = keep;
  }

  let hasProxy = $derived(proxyUrl.trim() !== '');

  /** Loads the sourcetable unless the proxy or a required login is missing. */
  function loadIfPossible() {
    const needsLogin = preset.emailLogin && host === preset.host && !username.trim();
    // Show the settings when the caster can't be used without them.
    if (!proxyUrl.trim() || needsLogin) {
      settingsOpen = true;
      ntrip.streams = [];
    } else {
      loadSourcetable();
    }
  }

  function selectPreset() {
    host = preset.host;
    port = preset.port;
    username = logins[host]?.username ?? '';
    password = logins[host]?.password ?? '';
    loadIfPossible();
  }

  let settingsOpen = $state(false);

  // Load the sourcetable of the saved (or first) caster on start.
  onMount(loadIfPossible);

  // Save all settings whenever one of them changes.
  $effect(() => {
    const h = host.trim();
    if (h) logins[h] = { username: username.trim(), password };
    /** @type {Settings} */
    const settings = {
      presetIndex,
      host: h,
      port: Number(port),
      proxyUrl: proxyUrl.trim(),
      forward,
      mountpoint: connectMount,
      rememberLogin,
      logins: rememberLogin ? logins : {},
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  });

  function connect() {
    ntrip.connect(proxyUrl.trim(), { host: host.trim(), port: Number(port), mountpoint: connectMount, ...credentials() });
  }

  // Rounded to ~1 km, so the list isn't re-sorted on every position update.
  let posKey = $derived(
    typeof position?.lat === 'number' && typeof position?.lon === 'number'
      ? `${position.lat.toFixed(2)},${position.lon.toFixed(2)}`
      : ''
  );

  let items = $derived.by(() => {
    const [lat, lon] = posKey ? posKey.split(',').map(Number) : [0, 0];
    const list = ntrip.streams.map((s) => ({
      s,
      distance: posKey && (s.latitude || s.longitude) ? GPS.Distance(lat, lon, s.latitude, s.longitude) : null,
    }));
    list.sort((a, b) =>
      a.distance != null && b.distance != null ? a.distance - b.distance : a.s.mountpoint.localeCompare(b.s.mountpoint)
    );
    return list;
  });

  let matches = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return items;
    return items.filter(({ s }) =>
      [s.mountpoint, s.identifier, s.country, s.network].some((v) => v?.toLowerCase().includes(q))
    );
  });

  let selected = $derived(items.find((i) => i.s.mountpoint === selectedName) ?? null);

  /** @param {number | null} km */
  function dist(km) {
    return km == null ? '' : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
  }

  /** @param {unknown} v */
  function text(v) {
    return v === null || v === undefined || v === '' ? '—' : String(v);
  }

  let detailRows = $derived.by(() => {
    if (!selected) return [];
    const { s, distance } = selected;
    return [
      ['Location', [s.identifier, s.country].filter(Boolean).join(', ') || '—'],
      ['Network', text(s.network)],
      ['Position', s.latitude || s.longitude ? `${s.latitude.toFixed(4)}° / ${s.longitude.toFixed(4)}°` : '—'],
      ['Distance', dist(distance) || '—'],
      ['Format', text(s.format)],
      ['Messages', text(s.formatDetails)],
      ['Carrier', CARRIER[s.carrier] ?? text(s.carrier)],
      ['Systems', text(s.navSystem)],
      ['Bitrate', s.bitrate ? `${s.bitrate} bit/s` : '—'],
      ['Authentication', AUTH[/** @type {'N' | 'B' | 'D'} */ (s.authentication)] ?? text(s.authentication)],
      ['Fee', s.fee === 'Y' ? 'yes' : 'no'],
    ];
  });

  let now = $state(Date.now());
  $effect(() => {
    if (!ntrip.streaming) return;
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });
</script>

<aside class="ntrip">
  <h2>NTRIP<Help term="NTRIP" /></h2>

  <div class="grid">
    <span>Caster</span>
    <select bind:value={presetIndex} onchange={selectPreset} disabled={ntrip.active}>
      {#each casters as c, i}<option value={i}>{c.name}</option>{/each}
    </select>
  </div>

  <details class="settings" bind:open={settingsOpen}>
    <summary>Settings{#if !settingsOpen}<span class="hint">{host}:{port}{username ? ` · ${username}` : ''}</span>{/if}</summary>
    {#if host === preset.host}<p class="note access">{preset.access}</p>{/if}
    <div class="grid">
      <span>Address</span>
      <div class="pair">
        <input type="text" bind:value={host} disabled={ntrip.active} spellcheck="false" aria-label="Caster host" />
        <input type="number" class="port" bind:value={port} min="1" max="65535" disabled={ntrip.active} aria-label="Caster port" />
      </div>

      <span>Login</span>
      <div class="pair">
        <input
          type="text"
          bind:value={username}
          placeholder={preset.emailLogin && host === preset.host ? 'E-mail address' : 'User name'}
          disabled={ntrip.active}
          autocomplete="username"
          spellcheck="false"
        />
        <input type="password" bind:value={password} placeholder="Password" disabled={ntrip.active} autocomplete="current-password" />
      </div>

      <span></span>
      <label class="check" title="Store user names and passwords in this browser (unencrypted)">
        <input type="checkbox" bind:checked={rememberLogin} /> Remember login
      </label>

      <span>Proxy</span>
      <input type="text" bind:value={proxyUrl} disabled={ntrip.active} spellcheck="false" aria-label="NTRIP proxy URL" />
    </div>
    <label class="check" title="Write the correction data to the connected serial port">
      <input type="checkbox" bind:checked={forward} /> Send to receiver
    </label>
  </details>

  <div class="actions">
    {#if ntrip.active}
      <button class="danger" onclick={() => ntrip.disconnect()}>Disconnect</button>
    {:else}
      <button class="primary" onclick={connect} disabled={!connectMount || !hasProxy}>
        Connect{connectMount ? ` ${connectMount}` : ''}
      </button>
    {/if}
    <span class="status" class:ok={ntrip.streaming}>{ntrip.status}</span>
  </div>
  {#if ntrip.active || ntrip.bytes}
    <p class="note">
      {ntrip.mountpoint}: {ntrip.bytes} bytes received{#if ntrip.streaming && now > ntrip.startTime}
        · {Math.round((ntrip.bytes * 8) / Math.max(1, (now - ntrip.startTime) / 1000))} bit/s{/if}
    </p>
  {/if}
  {#if ntrip.active && forward && !serialConnected}
    <p class="note error">Serial port not connected: corrections are not forwarded.</p>
  {/if}

  <div class="actions">
    <button onclick={loadSourcetable} disabled={ntrip.loadingTable || ntrip.active || !hasProxy}>
      {ntrip.loadingTable ? 'Loading…' : 'Load mountpoints'}
    </button>
    {#if ntrip.streams.length}<span class="note">{ntrip.streams.length} mountpoints</span>{/if}
  </div>
  {#if !hasProxy}
    <p class="note error">No NTRIP proxy configured: enter a proxy URL in Settings. Browsers can't connect to NTRIP casters directly.</p>
  {/if}
  {#if ntrip.tableError}<p class="note error">{ntrip.tableError}</p>{/if}

  {#if ntrip.streams.length}
    <input type="text" bind:value={filter} placeholder="Filter by name, location, country, network…" spellcheck="false" />
    <select class="list" size="6" bind:value={selectedName} aria-label="Mountpoint">
      {#each matches.slice(0, MAX_LIST) as { s, distance } (s.mountpoint)}
        <option value={s.mountpoint}>
          {s.mountpoint} — {[s.identifier, s.country].filter(Boolean).join(', ')}{distance != null ? ` · ${dist(distance)}` : ''}
        </option>
      {/each}
    </select>
    <p class="note">
      {matches.length > MAX_LIST ? `Showing ${MAX_LIST} of ${matches.length}` : `${matches.length} shown`},
      {posKey ? 'nearest first' : 'sorted by name (no GNSS position yet)'}.
    </p>
    {#if selected}
      <table>
        <tbody>
          {#each detailRows as [label, value]}
            <tr><th>{label}<Help term={label} /></th><td>{value}</td></tr>
          {/each}
        </tbody>
      </table>
      {#if selected.s.nmea}
        <p class="note error">This mountpoint expects the receiver position (NMEA GGA), which can't be sent through the proxy. It may not deliver data.</p>
      {/if}
    {/if}
  {:else}
    <input type="text" bind:value={manualMount} placeholder="Mountpoint name" spellcheck="false" disabled={ntrip.active} />
  {/if}
</aside>

<style>
  .ntrip {
    overflow: auto;
    padding: 10px 12px;
    background: var(--panel);
  }

  summary {
    display: flex;
    align-items: baseline;
    gap: 8px;
    cursor: pointer;
    user-select: none;
    list-style: none;
  }

  summary::-webkit-details-marker { display: none; }

  summary::before {
    content: '▸';
    color: var(--muted);
  }

  details[open] > summary::before { content: '▾'; }
  .settings { margin-top: 6px; }

  .settings > summary {
    color: var(--muted);
    font-size: 13px;
  }

  .settings[open] > summary { margin-bottom: 6px; }

  .access { margin: 0 0 6px; }

  .hint {
    font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace;
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  h2 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
  }

  .grid {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 6px 8px;
    color: var(--muted);
  }

  .grid input, .grid select { width: 100%; min-width: 0; }

  .pair {
    display: flex;
    gap: 6px;
    min-width: 0;
  }

  .pair input { flex: 1; }
  .pair .port { flex: 0 0 80px; }

  .ntrip > input, .list {
    width: 100%;
    margin-top: 6px;
  }

  .list {
    font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace;
    font-size: 12px;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    color: var(--muted);
  }

  .grid .check { margin-top: 0; }
  .grid .check input { width: auto; }

  button.primary { background: var(--primary); border-color: var(--primary); color: #fff; }
  button.danger { background: var(--danger); border-color: var(--danger); color: #fff; }

  .status {
    color: var(--muted);
    font-size: 12px;
    overflow-wrap: anywhere;
  }

  .status.ok { color: var(--ok); }

  .note {
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 12px;
  }

  .error { color: var(--danger); }

  table {
    width: 100%;
    margin-top: 8px;
    border-collapse: collapse;
    font-size: 12px;
  }

  th, td {
    padding: 3px 5px;
    border-bottom: 1px solid var(--border);
    text-align: left;
    vertical-align: top;
  }

  th {
    color: var(--muted);
    font-weight: normal;
    white-space: nowrap;
  }

  td {
    font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace;
    word-break: break-word;
  }
</style>
