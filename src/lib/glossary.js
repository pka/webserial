/** Mouse-over help for acronyms in panel labels and column headers. */
export const GLOSSARY = {
  GNSS: 'Global Navigation Satellite System: GPS, GLONASS, Galileo, BeiDou and others',
  RTCM: 'Radio Technical Commission for Maritime Services: the standard format for GNSS correction data (RTCM 3)',
  NTRIP: 'Networked Transport of RTCM via Internet Protocol: streams GNSS corrections from a caster over the internet',

  HDOP: 'Horizontal Dilution of Precision: accuracy in latitude and longitude.',
  PDOP: 'Position Dilution of Precision: overall 3D accuracy (horizontal + vertical)',
  VDOP: 'Vertical Dilution of Precision: accuracy in altitude.',
  PRN: 'Pseudo-Random Noise code: the number identifying a satellite within its constellation',
  SNR: 'Signal-to-Noise Ratio in dB-Hz: signal strength.',
  'σ Lat': 'Standard deviation of the latitude error in metres, estimated by the receiver (NMEA GST).',
  'σ Lon': 'Standard deviation of the longitude error in metres, estimated by the receiver (NMEA GST).',
  'σ Height': 'Standard deviation of the height error in metres, estimated by the receiver (NMEA GST).',
  'Error ellipse': 'Horizontal error ellipse (1 sigma): semi-major × semi-minor axis in metres, orientation of the major axis from true north (NMEA GST).',
  RMS: 'Root Mean Square of the pseudorange residuals in metres: how well the measurements agree (NMEA GST).',
  'Geoid sep.': 'Geoid separation in metres: height of the geoid (mean sea level) above the WGS84 ellipsoid. Ellipsoidal height = altitude + geoid separation (NMEA GGA).',
  Quality: 'Fix quality (NMEA GGA): fix (standalone), dgps-fix, rtk (fixed, cm level), rtk-float (dm level), estimated, …',
  Fix: 'Fix type (NMEA GSA): 2D (no altitude) or 3D.',
  Track: 'Course over ground in degrees from true north: direction of movement (NMEA RMC/VTG). Unreliable when standing still.',
  Heading: 'Orientation of the vehicle or antenna in degrees, from a dual-antenna receiver or compass (NMEA HDT). Differs from track when not moving straight.',
  'True north': 'Whether the heading refers to true (geographic) north rather than magnetic north (NMEA HDT).',
  Mode: 'Positioning mode reported in RMC/VTG: autonomous, differential, rtk (fixed), rtk-float, estimated, …',
  'Correction age': 'Seconds since the last differential correction was applied (NMEA GGA). Stays low while corrections arrive.',
  'Base station': 'ID of the reference station whose corrections are used (NMEA GGA).',

  ITRF: 'International Terrestrial Reference Frame: realization year of the station coordinates (0 = not specified)',
  'ECEF X/Y/Z': 'Earth-Centered, Earth-Fixed: Cartesian coordinates in metres, with the origin at the centre of the Earth',
  Msg: 'RTCM message type number',
  'C/N0 dB-Hz': 'Carrier-to-Noise density ratio in dB-Hz, per signal: signal strength.',
  Toe: 'Time of Ephemeris: reference time of the orbit data, in seconds of the GNSS week',
  IODE: 'Issue Of Data, Ephemeris: identifies an ephemeris set; SSR corrections refer to it',
  SSR: 'State Space Representation: corrections for satellite orbits, clocks and biases, used for PPP',
};

/** @param {string} term */
export function help(term) {
  return /** @type {Record<string, string>} */ (GLOSSARY)[term];
}
