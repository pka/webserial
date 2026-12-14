const MAX_CHARS = 200_000;
const encoder = new TextEncoder();

/** Starts a line in `output` that echoes a sent command (a private-use character, never received). */
export const ECHO_MARK = '\uE000';

/**
 * Reactive wrapper around a Web Serial port.
 * `connected`, `busy`, `status` and `output` can be read directly from components.
 */
export class SerialConnection {
  static supported = typeof navigator !== 'undefined' && 'serial' in navigator;

  port = $state.raw(null);
  busy = $state(false);
  status = $state(
    SerialConnection.supported
      ? 'Disconnected'
      : 'Web Serial API not supported. Use a Chromium-based desktop browser (Chrome, Edge, Opera).'
  );
  output = $state('');
  connected = $derived(this.port !== null);

  /**
   * Optional callback receiving every incoming chunk, as raw bytes and as decoded text.
   * @type {((bytes: Uint8Array, text: string) => void) | null}
   */
  ondata = null;

  #reader = null;
  #keepReading = false;
  #readLoopPromise = null;
  /** Text received since the last published update. */
  #pending = '';
  #frame = 0;

  // Fast streams deliver many chunks per frame; publish them to `output` at most once per frame.
  #append(text) {
    this.#pending += text;
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      let out = this.output + this.#pending;
      this.#pending = '';
      if (out.length > MAX_CHARS) out = out.slice(-MAX_CHARS);
      this.output = out;
    });
  }

  clear() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#pending = '';
    this.output = '';
  }

  async #readLoop(p) {
    const decoder = new TextDecoder();
    while (this.#keepReading && p.readable) {
      this.#reader = p.readable.getReader();
      try {
        while (true) {
          const { value, done } = await this.#reader.read();
          if (done) break;
          if (value) {
            const text = decoder.decode(value, { stream: true });
            this.#append(text);
            this.ondata?.(value, text);
          }
        }
      } catch (e) {
        if (this.#keepReading) this.#append(`\n[read error: ${e.message}]\n`);
      } finally {
        this.#reader.releaseLock();
        this.#reader = null;
      }
    }
  }

  /** @param {{ baudRate: number, dataBits: number, stopBits: number, parity: string, flowControl: string }} options */
  async connect({ baudRate, dataBits, stopBits, parity, flowControl }) {
    this.busy = true;
    try {
      // Web Serial typings aren't bundled with TypeScript's DOM lib.
      const p = await /** @type {any} */ (navigator).serial.requestPort();
      await p.open({
        baudRate: Number(baudRate),
        dataBits: Number(dataBits),
        stopBits: Number(stopBits),
        parity,
        flowControl,
      });
      this.port = p;
      this.#keepReading = true;
      const info = p.getInfo();
      const id = info.usbVendorId != null
        ? ` VID ${info.usbVendorId.toString(16).padStart(4, '0')}:PID ${info.usbProductId.toString(16).padStart(4, '0')}`
        : '';
      this.status = `Connected${id}`;
      this.#readLoopPromise = this.#readLoop(p);
      // Device unplugged or fatal error: clean up.
      this.#readLoopPromise.then(() => {
        if (this.#keepReading) this.disconnect('Device lost');
      });
    } catch (e) {
      if (e.name !== 'NotFoundError') this.status = `Error: ${e.message}`;
    } finally {
      this.busy = false;
    }
  }

  async disconnect(reason = 'Disconnected') {
    if (!this.port) return;
    this.busy = true;
    this.#keepReading = false;
    try { await this.#reader?.cancel(); } catch {}
    try { await this.#readLoopPromise; } catch {}
    await this.#writeChain;
    try { await this.port.close(); } catch {}
    this.port = null;
    this.#readLoopPromise = null;
    this.status = reason;
    this.busy = false;
  }

  /** @type {Promise<unknown>} */
  #writeChain = Promise.resolve();

  /**
   * Writes raw bytes. Writes are queued, because the port's writer can only be held by one
   * caller at a time (typed commands and NTRIP corrections may arrive together).
   * @param {Uint8Array} bytes
   * @returns {Promise<boolean>} true when the bytes were written successfully
   */
  write(bytes) {
    const result = this.#writeChain.then(async () => {
      if (!this.port?.writable) return false;
      const writer = this.port.writable.getWriter();
      try {
        await writer.write(bytes);
        return true;
      } catch (err) {
        this.status = `Write error: ${err.message}`;
        return false;
      } finally {
        writer.releaseLock();
      }
    });
    this.#writeChain = result;
    return result;
  }

  /** Shows a sent command as its own line in the terminal output. @param {string} text */
  #echo(text) {
    const last = (this.output + this.#pending).slice(-1);
    const newline = last && last !== '\n' && last !== '\r' ? '\n' : '';
    this.#append(`${newline}${ECHO_MARK}${text.replace(/[\r\n]+$/, '')}\n`);
  }

  /** Writes a text command and echoes it in the terminal. Returns true when it was written. */
  send(text) {
    if (this.port?.writable) this.#echo(text);
    return this.write(encoder.encode(text));
  }
}
