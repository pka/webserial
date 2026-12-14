import { GPS } from 'gps';

/**
 * @typedef {import('gps').GPSState & { gst?: import('gps').GST }} GnssState
 * `gst`: latest valid GST sentence (position error estimates), which `gps` decodes
 * but doesn't merge into its state.
 */

/**
 * Feeds a serial text stream into the `gps` NMEA decoder and exposes
 * a reactive snapshot of `gps.state`.
 */
export class GnssDecoder {
  /** @type {GnssState} */
  state = $state.raw({ processed: 0, errors: 0 });

  #gps = this.#createGps();
  /** @type {import('gps').GST | undefined} */
  #gst;
  #frame = 0;

  #createGps() {
    const gps = new GPS();
    gps.on('GST', (/** @type {import('gps').GST} */ record) => {
      if (record.valid) this.#gst = record;
    });
    return gps;
  }

  /** @param {string} chunk Raw text from the serial port, split anywhere. */
  feed(chunk) {
    try {
      this.#gps.updatePartial(chunk);
    } catch {
      // Malformed sentences are already counted in state.errors.
    }
    this.#scheduleRefresh();
  }

  reset() {
    this.#gps = this.#createGps();
    this.#gst = undefined;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.state = { processed: 0, errors: 0 };
  }

  // gps mutates its state in place; publish a copy at most once per frame.
  #scheduleRefresh() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.state = { ...this.#gps.state, gst: this.#gst };
    });
  }
}
