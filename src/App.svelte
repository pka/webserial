<script>
  import SettingsBar from './lib/SettingsBar.svelte';
  import Terminal from './lib/Terminal.svelte';
  import SendBar from './lib/SendBar.svelte';
  import GnssInfo from './lib/GnssInfo.svelte';
  import { SerialConnection } from './lib/serial.svelte.js';
  import { GnssDecoder } from './lib/gnss.svelte.js';

  const serial = new SerialConnection();
  const gnss = new GnssDecoder();
  serial.ondata = (text) => gnss.feed(text);

  let baudRate = $state(115200);
  let dataBits = $state(8);
  let stopBits = $state(1);
  let parity = $state('none');
  let flowControl = $state('none');
  let eol = $state('\r\n');
  let autoscroll = $state(true);

  function connect() {
    gnss.reset();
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
    <Terminal output={serial.output} {autoscroll} />
    <SendBar connected={serial.connected} onsend={(/** @type {string} */ text) => serial.send(text + eol)} />
  </section>
  <GnssInfo state={gnss.state} />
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

  .main > :global(.gnss) {
    width: 360px;
    flex-shrink: 0;
    border-left: 1px solid var(--border);
  }

  @media (max-width: 800px) {
    .main { flex-direction: column; }

    .main > :global(.gnss) {
      width: auto;
      max-height: 40vh;
      border-left: none;
      border-top: 1px solid var(--border);
    }
  }
</style>
