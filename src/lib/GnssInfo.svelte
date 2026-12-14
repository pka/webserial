<script>
  import Help from './Help.svelte';

  /** @type {{ state: import('./gnss.svelte.js').GnssState }} */
  let { state } = $props();


  /** @param {unknown} v @param {number} [digits] @param {string} [unit] */
  function num(v, digits = 2, unit = '') {
    return typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(digits)}${unit}` : '—';
  }

  /** @param {unknown} v */
  function text(v) {
    return v === null || v === undefined || v === '' ? '—' : String(v);
  }

  let rows = $derived([
    ['Time (UTC)', state.time instanceof Date && !isNaN(state.time.getTime()) ? state.time.toISOString().replace('T', ' ').replace('Z', '') : '—'],
    ['Latitude', num(state.lat, 8, '°')],
    ['Longitude', num(state.lon, 8, '°')],
    ['Altitude', num(state.alt, 2, ' m')],
    ['Geoid sep.', num(state.geoidal, 2, ' m')],
    ['Quality', text(state.quality)],
    ['Mode', text(state.mode)],
    ['Fix', text(state.fix)],
    ['Correction age', num(state.correctionAge, 1, ' s')],
    ['Base station', text(state.baseStationId)],
    ['Sats used', text(state.satsUsed)],
    ['Sats active', state.satsActive?.length ? state.satsActive.join(', ') : '—'],
    ['Sats visible', text(state.satsVisible?.length)],
    ['HDOP', num(state.hdop)],
    ['PDOP', num(state.pdop)],
    ['VDOP', num(state.vdop)],
    ['σ Lat', num(state.gst?.latitudeError, 3, ' m')],
    ['σ Lon', num(state.gst?.longitudeError, 3, ' m')],
    ['σ Height', num(state.gst?.heightError, 3, ' m')],
    [
      'Error ellipse',
      state.gst?.ellipseMajor != null && state.gst?.ellipseMinor != null
        ? `${num(state.gst.ellipseMajor, 3)} × ${num(state.gst.ellipseMinor, 3)} m @ ${num(state.gst.ellipseOrientation, 0, '°')}`
        : '—',
    ],
    ['RMS', num(state.gst?.rms, 3, ' m')],
    ['Speed', num(state.speed, 2, ' km/h')],
    ['Track', num(state.track, 1, '°')],
    ['Heading', num(state.heading, 1, '°')],
    ['True north', text(state.trueNorth)],
    ['Processed', text(state.processed)],
    ['Errors', text(state.errors)],
  ]);

  let satellites = $derived(
    [...(state.satsVisible ?? [])].sort(
      (a, b) => a.system.localeCompare(b.system) || (a.prn ?? 0) - (b.prn ?? 0)
    )
  );
</script>

<aside class="gnss">
  <h2>GNSS<Help term="GNSS" /> Information</h2>

  <table>
    <tbody>
      {#each rows as [label, value]}
        <tr><th>{label}<Help term={label} /></th><td>{value}</td></tr>
      {/each}
    </tbody>
  </table>

  {#if satellites.length}
    <h3>Satellites in view</h3>
    <table class="sats">
      <thead>
        <tr>
          {#each ['System', 'PRN', 'Elev', 'Azim', 'SNR', 'Status'] as col}<th>{col}<Help term={col} /></th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each satellites as s (s.key)}
          <tr>
            <td>{s.system}</td>
            <td>{text(s.prn)}</td>
            <td>{text(s.elevation)}</td>
            <td>{text(s.azimuth)}</td>
            <td>{text(s.snr)}</td>
            <td>{text(s.status)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</aside>

<style>
  .gnss {
    overflow: auto;
    padding: 10px 12px;
    background: var(--panel);
  }

  h2, h3 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
  }

  h3 { margin-top: 14px; }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  th, td {
    padding: 3px 6px;
    border-bottom: 1px solid var(--border);
    text-align: left;
    vertical-align: top;
  }

  tbody th {
    color: var(--muted);
    font-weight: normal;
    white-space: nowrap;
  }

  td {
    font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace;
    word-break: break-word;
  }

  .sats th { color: var(--muted); font-weight: normal; }

</style>
