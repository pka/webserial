import { GPS } from 'gps';

/**
 * Fields that `gps` decodes but doesn't merge into its state:
 * - `gst`: latest valid GST sentence (position error estimates)
 * - `correctionAge`, `baseStationId`: differential correction age (s) and base station from GGA
 * - `mode`: FAA mode indicator from RMC or VTG (autonomous, differential, rtk, rtk-float, …)
 * @typedef {{
 *   gst?: import('gps').GST,
 *   correctionAge?: number | null,
 *   baseStationId?: number | null,
 *   mode?: import('gps').FAAMode | null,
 * }} GnssExtra
 * @typedef {import('gps').GPSState & GnssExtra} GnssState
 */

/**
 * Feeds a serial text stream into the `gps` NMEA decoder and exposes
 * a reactive snapshot of `gps.state`.
 */
export class GnssDecoder {
  /** @type {GnssState} */
  state = $state.raw({ processed: 0, errors: 0 });

  #gps = this.#createGps();
  /** @type {GnssExtra} */
  #extra = {};
  #frame = 0;

  #createGps() {
    const gps = new GPS();
    gps.on('GST', (/** @type {import('gps').GST} */ record) => {
      if (record.valid) this.#extra.gst = record;
    });
    gps.on('GGA', (/** @type {import('gps').GGA} */ record) => {
      if (!record.valid) return;
      // Both are empty without a differential (DGPS/RTK) solution.
      this.#extra.correctionAge = record.age;
      this.#extra.baseStationId = record.stationID;
    });
    /** @param {import('gps').RMC | import('gps').VTG} record */
    const updateMode = (record) => {
      if (record.valid && record.faa) this.#extra.mode = record.faa;
    };
    gps.on('RMC', updateMode);
    gps.on('VTG', updateMode);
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
    this.#extra = {};
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.state = { processed: 0, errors: 0 };
  }

  // gps mutates its state in place; publish a copy at most once per frame.
  #scheduleRefresh() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.state = { ...this.#gps.state, ...this.#extra };
    });
  }
}
