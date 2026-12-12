<script>
  let { output, autoscroll } = $props();

  /** @type {HTMLPreElement | undefined} */
  let termEl;
  let display = $derived(output.replace(/\r\n?/g, '\n'));

  $effect(() => {
    display;
    if (autoscroll && termEl) termEl.scrollTop = termEl.scrollHeight;
  });
</script>

<pre class="terminal" bind:this={termEl}>{display}</pre>
