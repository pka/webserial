<script>
  import { ecefToGeodetic } from 'gnss-js/coordinates';
  import SettingsBar from './lib/SettingsBar.svelte';
  import Terminal from './lib/Terminal.svelte';
  import SendBar from './lib/SendBar.svelte';
  import GnssInfo from './lib/GnssInfo.svelte';
  import RtcmInfo from './lib/RtcmInfo.svelte';
  import NtripInfo from './lib/NtripInfo.svelte';

  import { SerialConnection } from './lib/serial.svelte.js';
  import { GnssDecoder } from './lib/gnss.svelte.js';
  import { RtcmDecoder } from './lib/rtcm.svelte.js';
  import { NtripClient } from './lib/ntrip.svelte.js';

  const serial = new SerialConnection();
  const gnss = new GnssDecoder();
  const rtcm = new RtcmDecoder();
  /** Data source of the RTCM panel. @type {'ntrip' | 'serial'} */
  let rtcmSource = $state(localStorage.getItem('rtcm-source') === 'serial' ? 'serial' : 'ntrip');

  serial.ondata = (bytes, text) => {
    gnss.feed(text);
    if (rtcmSource === 'serial') rtcm.feed(bytes);
  };

  // NTRIP corrections are written to the receiver when enabled in the NTRIP panel.
  const ntrip = new NtripClient();
  let forwardNtrip = $state(false);
  ntrip.onconnect = () => {
    if (rtcmSource === 'ntrip') rtcm.reset();
  };
  ntrip.ondata = (bytes) => {
    if (rtcmSource === 'ntrip') rtcm.feed(bytes);
    if (forwardNtrip && serial.connected) serial.write(bytes);
  };

  /** @param {'ntrip' | 'serial'} source */
  function setRtcmSource(source) {
    rtcmSource = source;
    localStorage.setItem('rtcm-source', source);
    rtcm.reset();
  }

  /** Main view: serial terminal or map. @type {'terminal' | 'map'} */
  let view = $state('terminal');
  // MapLibre is large: load it the first time the map is shown, then keep it mounted.
  /** @type {Promise<typeof import('./lib/MapView.svelte')> | null} */
  let mapModule = $state(null);
  $effect(() => {
    if (view === 'map' && !mapModule) mapModule = import('./lib/MapView.svelte');
  });

  const SERIAL_KEY = 'serial-settings';
  /** @type {Record<string, any>} */
  let savedSerial = {};
  try {
    savedSerial = JSON.parse(localStorage.getItem(SERIAL_KEY) ?? '{}') ?? {};
  } catch {}

  let baudRate = $state(savedSerial.baudRate ?? 115200);
  let dataBits = $state(savedSerial.dataBits ?? 8);
  let stopBits = $state(savedSerial.stopBits ?? 1);
  let parity = $state(savedSerial.parity ?? 'none');
  let flowControl = $state(savedSerial.flowControl ?? 'none');
  let eol = $state(savedSerial.eol ?? '\r\n');
  let autoscroll = $state(savedSerial.autoscroll ?? true);
  let cutBinary = $state(savedSerial.cutBinary ?? true);

  // Save the serial and terminal settings whenever one of them changes.
  $effect(() => {
    const settings = { baudRate, dataBits, stopBits, parity, flowControl, eol, autoscroll, cutBinary };
    localStorage.setItem(SERIAL_KEY, JSON.stringify(settings));
  });

  /** Reference station position from RTCM 1005/1006, in degrees. */
  let rtcmPosition = $derived.by(() => {
    const p = rtcm.state.station.position;
    if (!p) return null;
    const [lat, lon] = ecefToGeodetic(p[0], p[1], p[2]);
    return { lat: (lat * 180) / Math.PI, lon: (lon * 180) / Math.PI };
  });

  /** Horizontal 1-sigma position error in metres from NMEA GST: sqrt(σlat² + σlon²). */
  let horizontalError = $derived.by(() => {
    const lat = gnss.state.gst?.latitudeError;
    const lon = gnss.state.gst?.longitudeError;
    return typeof lat === 'number' && typeof lon === 'number' ? Math.hypot(lat, lon) : null;
  });

  let position = $derived(
    gnss.state.lat != null && gnss.state.lon != null ? { lat: gnss.state.lat, lon: gnss.state.lon } : null
  );

  function connect() {
    gnss.reset();
    if (rtcmSource === 'serial') rtcm.reset();
    serial.connect({ baudRate, dataBits, stopBits, parity, flowControl });
  }
</script>

<main class="main">
  <section class="console">
    <SettingsBar
      bind:view
      bind:baudRate
      bind:dataBits
      bind:stopBits
      bind:parity
      bind:flowControl
      bind:eol
      bind:autoscroll
      bind:cutBinary
      connected={serial.connected}
      busy={serial.busy}
      supported={SerialConnection.supported}
      status={serial.status}
      onconnect={connect}
      ondisconnect={() => serial.disconnect()}
      onclear={() => serial.clear()}
    />
    <!-- Both views stay mounted, so the map isn't reloaded on every switch. -->
    <div class="view" hidden={view !== 'terminal'}>
      <Terminal output={serial.output} {autoscroll} {cutBinary} />
      <SendBar connected={serial.connected} onsend={(/** @type {string} */ text) => serial.send(text + eol)} />
    </div>
    <div class="view" hidden={view !== 'map'}>
      {#if mapModule}
        {#await mapModule then { default: MapView }}
          <MapView gnssPosition={position} {rtcmPosition} gnssError={horizontalError} />
        {:catch e}
          <p class="map-error">Map could not be loaded: {e.message}</p>
        {/await}
      {/if}
    </div>
  </section>
  <div class="side">
    <GnssInfo state={gnss.state} />
    <div class="stack">
      <NtripInfo {ntrip} {position} serialConnected={serial.connected} bind:forward={forwardNtrip} />
      <RtcmInfo state={rtcm.state} bind:source={() => rtcmSource, setRtcmSource} />
    </div>
  </div>
</main>

<style>
  .main {
    flex: 1;
    display: flex;
    min-height: 0;
  }

  .console {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .view {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .view[hidden] { display: none; }

  .map-error { padding: 12px; color: var(--danger); }

  .view > :global(.terminal),
  .view > :global(.map) {
    flex: 1;
    min-height: 0;
  }

  .side {
    display: flex;
    flex-shrink: 0;
    min-height: 0;
  }

  .side > :global(*) {
    border-left: 1px solid var(--border);
  }

  .side > :global(.gnss) { width: 340px; }
  .side > .stack { width: 440px; }

  /* NTRIP on top of RTCM; NTRIP takes at most half the height, RTCM the rest. */
  .stack {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .stack > :global(.ntrip) {
    flex: 0 1 auto;
    max-height: 50%;
  }

  .stack > :global(.rtcm) {
    flex: 1;
    min-height: 0;
    border-top: 1px solid var(--border);
  }

  @media (max-width: 1200px) {
    .main { flex-direction: column; }

    .side {
      height: 40vh;
      border-top: 1px solid var(--border);
    }

    .side > :global(.gnss),
    .side > .stack {
      flex: 1;
      width: auto;
      min-width: 0;
    }

    .side > :global(:first-child) { border-left: none; }
  }

  @media (max-width: 700px) {
    .side { flex-direction: column; height: 60vh; }

    .side > :global(.gnss),
    .side > .stack {
      flex: 1;
      min-height: 0;
      border-left: none;
    }

    .side > .stack { border-top: 1px solid var(--border); }
  }
</style>
