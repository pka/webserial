<script>
  import SettingsBar from './lib/SettingsBar.svelte';
  import Terminal from './lib/Terminal.svelte';
  import SendBar from './lib/SendBar.svelte';
  import GnssInfo from './lib/GnssInfo.svelte';
  import RtcmInfo from './lib/RtcmInfo.svelte';
  import { SerialConnection } from './lib/serial.svelte.js';
  import { GnssDecoder } from './lib/gnss.svelte.js';
  import { RtcmDecoder } from './lib/rtcm.svelte.js';

  const serial = new SerialConnection();
  const gnss = new GnssDecoder();
  const rtcm = new RtcmDecoder();
  serial.ondata = (bytes, text) => {
    gnss.feed(text);
    rtcm.feed(bytes);
  };

  let baudRate = $state(115200);
  let dataBits = $state(8);
  let stopBits = $state(1);
  let parity = $state('none');
  let flowControl = $state('none');
  let eol = $state('\r\n');
  let autoscroll = $state(true);
  let cutBinary = $state(true);

  function connect() {
    gnss.reset();
    rtcm.reset();
    serial.connect({ baudRate, dataBits, stopBits, parity, flowControl });
  }
</script>

<SettingsBar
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

<main class="main">
  <section class="console">
    <Terminal output={serial.output} {autoscroll} {cutBinary} />
    <SendBar connected={serial.connected} onsend={(/** @type {string} */ text) => serial.send(text + eol)} />
  </section>
  <div class="side">
    <GnssInfo state={gnss.state} />
    <RtcmInfo state={rtcm.state} />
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

  .console > :global(.terminal) {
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
  .side > :global(.rtcm) { width: 440px; }

  @media (max-width: 1200px) {
    .main { flex-direction: column; }

    .side {
      height: 40vh;
      border-top: 1px solid var(--border);
    }

    .side > :global(.gnss),
    .side > :global(.rtcm) {
      flex: 1;
      width: auto;
      min-width: 0;
    }

    .side > :global(:first-child) { border-left: none; }
  }

  @media (max-width: 700px) {
    .side { flex-direction: column; height: 50vh; }

    .side > :global(.gnss),
    .side > :global(.rtcm) {
      flex: 1;
      min-height: 0;
      border-left: none;
    }

    .side > :global(.rtcm) { border-top: 1px solid var(--border); }
  }
</style>
