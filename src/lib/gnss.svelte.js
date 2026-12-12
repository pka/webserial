import { GPS } from 'gps';

/**
 * Feeds a serial text stream into the `gps` NMEA decoder and exposes
 * a reactive snapshot of `gps.state`.
 */
export class GnssDecoder {
  /** @type {import('gps').GPSState} */
  state = $state.raw({ processed: 0, errors: 0 });

  #gps = new GPS();
  #frame = 0;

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
    this.#gps = new GPS();
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.state = { processed: 0, errors: 0 };
  }

  // gps mutates its state in place; publish a copy at most once per frame.
  #scheduleRefresh() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.state = { ...this.#gps.state };
    });
  }
}
