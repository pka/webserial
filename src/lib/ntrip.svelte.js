import { connectToMountpoint, fetchSourcetable } from 'gnss-js/ntrip';

/**
 * Proxy used by default: VITE_NTRIP_PROXY if set at build time, otherwise the dev server
 * middleware (vite-ntrip-proxy.js). Static builds have no proxy, so it's empty there.
 */
export const DEFAULT_PROXY =
  import.meta.env.VITE_NTRIP_PROXY ||
  (import.meta.env.DEV ? new URL('/ntrip-proxy', location.origin).href : '');

/**
 * NTRIP client on top of gnss-js/ntrip. Requests go through an NTRIP proxy, because
 * browsers can't fetch from casters directly.
 */
export class NtripClient {
  /** Mountpoint list of the last loaded sourcetable. @type {import('gnss-js/ntrip').NtripStream[]} */
  streams = $state.raw([]);
  loadingTable = $state(false);
  tableError = $state('');

  /** A stream request is running (connecting or streaming). */
  active = $state(false);
  /** The caster accepted the request and corrections are flowing. */
  streaming = $state(false);
  status = $state('Disconnected');
  mountpoint = $state('');
  bytes = $state(0);
  startTime = $state(0);

  /** Receives each block of correction data. @type {((bytes: Uint8Array) => void) | null} */
  ondata = null;
  /** Called when the caster accepted a stream request, before the first data. @type {(() => void) | null} */
  onconnect = null;

  /** @type {AbortController | null} */
  #controller = null;
  #bytes = 0;
  #frame = 0;

  /**
   * @param {string} proxyUrl
   * @param {{ host: string, port: number, username?: string, password?: string }} caster
   */
  async loadSourcetable(proxyUrl, caster) {
    this.loadingTable = true;
    this.tableError = '';
    this.streams = [];
    try {
      const table = await fetchSourcetable(proxyUrl, { ...caster, version: '2.0' });
      this.streams = table.streams;
      if (!table.streams.length) this.tableError = 'The caster returned no mountpoints.';
    } catch (e) {
      this.tableError = /** @type {Error} */ (e).message;
    } finally {
      this.loadingTable = false;
    }
  }

  /**
   * @param {string} proxyUrl
   * @param {{ host: string, port: number, mountpoint: string, username?: string, password?: string }} request
   */
  async connect(proxyUrl, request) {
    this.disconnect();
    const controller = new AbortController();
    this.#controller = controller;
    this.#bytes = 0;
    this.bytes = 0;
    this.active = true;
    this.streaming = false;
    this.mountpoint = request.mountpoint;
    this.status = `Connecting to ${request.host}:${request.port}/${request.mountpoint}…`;

    try {
      const { reader } = await connectToMountpoint(proxyUrl, { ...request, version: '2.0' }, controller.signal);
      if (this.#controller !== controller) return;
      this.streaming = true;
      this.startTime = Date.now();
      this.status = `Streaming ${request.mountpoint}`;
      this.onconnect?.();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        this.#bytes += value.length;
        this.#scheduleRefresh();
        this.ondata?.(value);
      }
      if (this.#controller === controller) this.status = 'Stream ended by caster';
    } catch (e) {
      if (this.#controller === controller && /** @type {Error} */ (e).name !== 'AbortError') {
        this.status = `Error: ${/** @type {Error} */ (e).message}`;
      }
    } finally {
      if (this.#controller === controller) this.#cleanup();
    }
  }

  disconnect() {
    const controller = this.#controller;
    if (!controller) return;
    this.#cleanup();
    controller.abort();
    this.status = 'Disconnected';
  }

  #cleanup() {
    this.#controller = null;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.bytes = this.#bytes;
    this.active = false;
    this.streaming = false;
  }

  #scheduleRefresh() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.bytes = this.#bytes;
    });
  }
}
