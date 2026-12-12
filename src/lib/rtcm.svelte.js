import {
  Rtcm3Decoder,
  decodeObs,
  decodeEphemeris,
  decodeSsr,
  decodeIgsSsr,
  createStationMeta,
  updateStationMeta,
  rtcm3Constellation,
  RTCM3_MESSAGE_NAMES,
} from 'gnss-js/rtcm3';

/** Satellites not refreshed within this window are dropped from the observation table. */
const OBS_TIMEOUT_MS = 10_000;

/**
 * @typedef {{ messageType: number, name: string, constellation: string | null, count: number, bytes: number, lastSeen: number }} MessageRow
 * @typedef {{ prn: string, system: string, messageType: number, epochMs: number, signals: import('gnss-js/rtcm3').ObsSignal[], lastSeen: number }} ObsRow
 * @typedef {import('gnss-js/rtcm3').SsrSatCorrection & { messageType: number, kind: string, epochS: number, lastSeen: number }} SsrRow
 * @typedef {{
 *   totalBytes: number,
 *   totalFrames: number,
 *   startTime: number,
 *   messages: MessageRow[],
 *   station: import('gnss-js/rtcm3').StationMeta,
 *   observations: ObsRow[],
 *   ephemerides: import('gnss-js/rtcm3').EphemerisInfo[],
 *   ssr: SsrRow[],
 * }} RtcmState
 */

/** @returns {RtcmState} */
function emptyState() {
  return {
    totalBytes: 0,
    totalFrames: 0,
    startTime: Date.now(),
    messages: [],
    station: createStationMeta(),
    observations: [],
    ephemerides: [],
    ssr: [],
  };
}

/**
 * Extracts RTCM3 frames from the raw serial byte stream, decodes them with
 * gnss-js and exposes a reactive, table-friendly snapshot.
 */
export class RtcmDecoder {
  state = $state.raw(emptyState());

  #decoder = new Rtcm3Decoder();
  #startTime = Date.now();
  #totalBytes = 0;
  #totalFrames = 0;
  /** @type {Map<number, MessageRow>} */
  #messages = new Map();
  #station = createStationMeta();
  /** @type {Map<string, ObsRow>} */
  #observations = new Map();
  /** @type {Map<string, import('gnss-js/rtcm3').EphemerisInfo>} */
  #ephemerides = new Map();
  /** @type {Map<string, SsrRow>} */
  #ssr = new Map();
  #frame = 0;

  /** @param {Uint8Array} bytes */
  feed(bytes) {
    const frames = this.#decoder.decode(bytes);
    if (!frames.length) return;
    const now = Date.now();

    for (const frame of frames) {
      this.#totalFrames++;
      this.#totalBytes += frame.length + 6; // header (3) + CRC (3)
      this.#countMessage(frame, now);

      if (updateStationMeta(this.#station, frame)) continue;

      const obs = decodeObs(frame);
      if (obs) {
        for (const sat of obs.observations) {
          this.#observations.set(sat.prn, {
            prn: sat.prn,
            system: sat.system,
            messageType: obs.messageType,
            epochMs: obs.epochMs,
            signals: sat.signals,
            lastSeen: now,
          });
        }
        continue;
      }

      const eph = decodeEphemeris(frame);
      if (eph) {
        this.#ephemerides.set(eph.prn, eph);
        continue;
      }

      const ssr = decodeSsr(frame) ?? decodeIgsSsr(frame);
      if (ssr) {
        for (const sat of ssr.satellites) {
          // Different SSR kinds (orbit, clock, bias…) for one satellite are merged into one row.
          const prev = this.#ssr.get(sat.prn);
          this.#ssr.set(sat.prn, {
            ...prev,
            ...sat,
            messageType: ssr.messageType,
            kind: ssr.kind,
            epochS: ssr.epochS,
            lastSeen: now,
          });
        }
      }
    }

    this.#scheduleRefresh();
  }

  reset() {
    this.#decoder.reset();
    this.#startTime = Date.now();
    this.#totalBytes = 0;
    this.#totalFrames = 0;
    this.#messages.clear();
    this.#station = createStationMeta();
    this.#observations.clear();
    this.#ephemerides.clear();
    this.#ssr.clear();
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.state = emptyState();
  }

  /** @param {import('gnss-js/rtcm3').Rtcm3Frame} frame @param {number} now */
  #countMessage(frame, now) {
    let row = this.#messages.get(frame.messageType);
    if (!row) {
      row = {
        messageType: frame.messageType,
        name: RTCM3_MESSAGE_NAMES[frame.messageType] ?? 'Unknown',
        constellation: rtcm3Constellation(frame.messageType),
        count: 0,
        bytes: 0,
        lastSeen: now,
      };
      this.#messages.set(frame.messageType, row);
    }
    row.count++;
    row.bytes += frame.length + 6;
    row.lastSeen = now;
  }

  // Decoders mutate their maps in place; publish sorted copies at most once per frame.
  #scheduleRefresh() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      const now = Date.now();
      for (const [prn, row] of this.#observations) {
        if (now - row.lastSeen > OBS_TIMEOUT_MS) this.#observations.delete(prn);
      }
      /** @param {{ prn: string }} a @param {{ prn: string }} b */
      const byPrn = (a, b) => a.prn.localeCompare(b.prn);
      this.state = {
        totalBytes: this.#totalBytes,
        totalFrames: this.#totalFrames,
        startTime: this.#startTime,
        messages: [...this.#messages.values()].map((m) => ({ ...m })).sort((a, b) => a.messageType - b.messageType),
        station: { ...this.#station },
        observations: [...this.#observations.values()].sort(byPrn),
        ephemerides: [...this.#ephemerides.values()].sort(byPrn),
        ssr: [...this.#ssr.values()].sort(byPrn),
      };
    });
  }
}
