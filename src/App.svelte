<script>
  import SettingsBar from './lib/SettingsBar.svelte';
  import Terminal from './lib/Terminal.svelte';
  import SendBar from './lib/SendBar.svelte';
  import { SerialConnection } from './lib/serial.svelte.js';

  const serial = new SerialConnection();

  let baudRate = $state(115200);
  let dataBits = $state(8);
  let stopBits = $state(1);
  let parity = $state('none');
  let flowControl = $state('none');
  let eol = $state('\r\n');
  let autoscroll = $state(true);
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
  onconnect={() => serial.connect({ baudRate, dataBits, stopBits, parity, flowControl })}
  ondisconnect={() => serial.disconnect()}
  onclear={() => serial.clear()}
/>

<Terminal output={serial.output} {autoscroll} />

<SendBar connected={serial.connected} onsend={(/** @type {string} */ text) => serial.send(text + eol)} />
