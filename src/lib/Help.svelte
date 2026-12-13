<script>
  import { help } from './glossary.js';

  /** @type {{ term: string }} */
  let { term } = $props();

  let text = $derived(help(term));
</script>

{#if text}<span class="help" title={text} aria-label={text} role="img">i</span>{/if}

<style>
  .help {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-left: 3px;
    border: 1px solid var(--muted);
    border-radius: 50%;
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 7px;
    font-style: normal;
    font-weight: bold;
    line-height: 7px;
    text-align: center;
    vertical-align: 2px;
    color: var(--muted);
  }

  .help:hover { color: var(--text); border-color: var(--text); }
</style>
