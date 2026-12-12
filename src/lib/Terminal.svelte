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

<style>
  .terminal {
    margin: 0;
    padding: 10px 12px;
    overflow: auto;
    background: #000;
    color: var(--term-fg);
    font-family: ui-monospace, 'Cascadia Mono', 'DejaVu Sans Mono', Menlo, Consolas, monospace;
    font-size: 13px;
    line-height: 1.35;
    white-space: pre-wrap;
    word-break: break-all;
  }
</style>
