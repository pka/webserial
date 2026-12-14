<script>
  import { ecefToGeodetic } from 'gnss-js/coordinates';
  import Help from './Help.svelte';

  /** @type {{ state: import('./rtcm.svelte.js').RtcmState, source?: 'ntrip' | 'serial' }} */
  let { state: info, source = $bindable('ntrip') } = $props();

  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  /** @param {unknown} v @param {number} [digits] @param {string} [unit] */
  function num(v, digits = 2, unit = '') {
    return typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(digits)}${unit}` : '—';
  }

  /** @param {unknown} v */
  function text(v) {
    return v === null || v === undefined || v === '' ? '—' : String(v);
  }

  /** @param {number} t */
  function age(t) {
    return `${Math.max(0, Math.round((now - t) / 1000))} s`;
  }

  let elapsedS = $derived(Math.max(1, (now - info.startTime) / 1000));

  let stationRows = $derived.by(() => {
    const s = info.station;
    const rows = [['Station ID', text(s.stationId)], ['ITRF', text(s.itrf)]];
    if (s.position) {
      const [x, y, z] = s.position;
      const [lat, lon, h] = ecefToGeodetic(x, y, z);
      rows.push(
        ['ECEF X/Y/Z', `${x.toFixed(3)} / ${y.toFixed(3)} / ${z.toFixed(3)} m`],
        ['Lat / Lon', `${num((lat * 180) / Math.PI, 8, '°')} / ${num((lon * 180) / Math.PI, 8, '°')}`],
        ['Ellips. height', num(h, 3, ' m')]
      );
    }
    rows.push(
      ['Antenna height', num(s.antennaHeight, 3, ' m')],
      ['Antenna', [s.antennaType, s.antennaSerial].filter(Boolean).join(' / ') || '—'],
      ['Receiver', [s.receiverType, s.receiverFirmware, s.receiverSerial].filter(Boolean).join(' / ') || '—'],
      ['Description', text(s.description)]
    );
    return rows;
  });
</script>

<aside class="rtcm">
  <header>
    <h2>RTCM<Help term="RTCM" /></h2>
    <label>
      Source
      <select bind:value={source}>
        <option value="ntrip">NTRIP</option>
        <option value="serial">Serial</option>
      </select>
    </label>
  </header>

  <table>
    <tbody>
      <tr><th>Frames</th><td>{info.totalFrames}</td></tr>
      <tr><th>Bytes</th><td>{info.totalBytes}</td></tr>
      <tr><th>Rate</th><td>{num(info.totalFrames / elapsedS, 1, ' msg/s')} · {num((info.totalBytes * 8) / elapsedS, 0, ' bit/s')}</td></tr>
    </tbody>
  </table>

  {#if info.station.stationId !== null || info.station.position}
    <h3>Station</h3>
    <table>
      <tbody>
        {#each stationRows as [label, value]}
          <tr><th>{label}<Help term={label} /></th><td>{value}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}

  {#if info.messages.length}
    <h3>Messages</h3>
    <table class="grid">
      <thead><tr><th>Type</th><th>Name</th><th>Count</th><th>Bytes</th><th>Age</th></tr></thead>
      <tbody>
        {#each info.messages as m (m.messageType)}
          <tr><td>{m.messageType}</td><td class="wrap">{m.name}</td><td>{m.count}</td><td>{m.bytes}</td><td>{age(m.lastSeen)}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}

  {#if info.observations.length}
    <h3>Observations ({info.observations.length})</h3>
    <table class="grid">
      <thead><tr>{#each ['PRN', 'Msg', 'Signals', 'C/N0 dB-Hz'] as col}<th>{col}<Help term={col} /></th>{/each}</tr></thead>
      <tbody>
        {#each info.observations as o (o.prn)}
          <tr>
            <td>{o.prn}</td>
            <td>{o.messageType}</td>
            <td class="wrap">{o.signals.map((s) => s.rinexCode).join(' ')}</td>
            <td class="wrap">{o.signals.map((s) => num(s.cn0, 0)).join(' ')}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}

  {#if info.ephemerides.length}
    <h3>Ephemerides ({info.ephemerides.length})</h3>
    <table class="grid">
      <thead><tr>{#each ['PRN', 'Msg', 'Health', 'Week', 'Toe', 'IODE', 'Age'] as col}<th>{col}<Help term={col} /></th>{/each}</tr></thead>
      <tbody>
        {#each info.ephemerides as e (e.prn)}
          <tr>
            <td>{e.prn}</td>
            <td>{e.messageType}</td>
            <td class:bad={e.health !== 0}>{e.health}</td>
            <td>{text(e.week)}</td>
            <td>{text(e.toe)}</td>
            <td>{text(e.iode)}</td>
            <td>{age(e.lastReceived)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}

  {#if info.ssr.length}
    <h3>SSR<Help term="SSR" /> corrections ({info.ssr.length})</h3>
    <table class="grid">
      <thead><tr>{#each ['PRN', 'Msg', 'IODE', 'Radial', 'Along', 'Cross', 'Clock c0', 'Biases'] as col}<th>{col}<Help term={col} /></th>{/each}</tr></thead>
      <tbody>
        {#each info.ssr as s (s.prn)}
          <tr>
            <td>{s.prn}</td>
            <td>{s.messageType}</td>
            <td>{text(s.iode)}</td>
            <td>{num(s.deltaRadial, 3)}</td>
            <td>{num(s.deltaAlongTrack, 3)}</td>
            <td>{num(s.deltaCrossTrack, 3)}</td>
            <td>{num(s.c0, 3)}</td>
            <td>{(s.codeBiases?.length ?? 0) + (s.phaseBiases?.length ?? 0) || '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="note">Orbit and clock values in metres.</p>
  {/if}
</aside>

<style>
  .rtcm {
    overflow: auto;
    padding: 10px 12px;
    background: var(--panel);
  }

  h2, h3 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
  }

  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }

  header h2 { margin: 0; }

  header label {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 12px;
  }

  header select { padding: 2px 6px; font-size: 12px; }

  h3 { margin-top: 14px; }

  table {
    width: 100%;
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
    white-space: nowrap;
  }

  td.wrap { white-space: normal; word-break: break-word; }
  td.bad { color: var(--danger); }

  .note {
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 12px;
  }
</style>
