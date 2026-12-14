<script>
  import { ECHO_MARK } from './serial.svelte.js';

  /** @type {{ output: string, autoscroll: boolean, cutBinary: boolean }} */
  let { output, autoscroll, cutBinary } = $props();

  // Control characters, or U+FFFD from bytes that aren't valid UTF-8.
  const BINARY = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/;

  /** @type {HTMLDivElement | undefined} */
  let termEl;
  let lines = $derived(
    output
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((text) =>
        text.startsWith(ECHO_MARK)
          ? { text: text.slice(1), sent: true, binary: false }
          : { text, sent: false, binary: cutBinary && BINARY.test(text) }
      )
  );

  $effect(() => {
    lines;
    if (autoscroll && termEl) termEl.scrollTop = termEl.scrollHeight;
  });
</script>

<div class="terminal" role="log" bind:this={termEl}>
  {#each lines as line}
    <div class="line" class:binary={line.binary} class:sent={line.sent}>{line.text || ' '}</div>
  {/each}
</div>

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
  }

  .line {
    white-space: pre-wrap;
    word-break: break-all;
  }

  /* Commands sent by the user. */
  .line.sent { color: var(--term-sent); }

  /* Binary data has few line breaks: cut it at the right edge instead of wrapping. */
  .line.binary {
    white-space: pre;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
