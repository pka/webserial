# Web Serial Terminal

A browser serial terminal using the Web Serial API with live decoding of NMEA and RTCM3 data from GNSS receivers.

**Live app:** <https://pka.github.io/webserial/>

![Web Serial Terminal connected to a GNSS receiver](screenshot.jpg)

## Usage

Note: requires HTTPS or localhost.

```sh
npm install
npm run dev
```

Open the page, choose settings, click **Connect** and pick the USB serial device.

## NTRIP corrections

The NTRIP panel loads a caster's mountpoints and streams corrections to the
connected receiver, using `gnss-js/ntrip`. Presets for common casters are in
`src/ntrip-casters.json`.

Browsers can't fetch from NTRIP casters directly (plain HTTP, no CORS, custom
headers), so requests go through an NTRIP proxy. `npm run dev` and
`npm run preview` include one at `/ntrip-proxy` (`vite-ntrip-proxy.js`). The
hosted version has no proxy: there, enter the URL of a proxy that
speaks the `gnss-js` protocol (caster in `X-Ntrip-Host` / `X-Ntrip-Port`
headers), or set `VITE_NTRIP_PROXY` at build time.

## License

Copyright (C) 2026 the WebTerminal contributors.

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, version 3 of the License only.

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License along
with this program (see [LICENSE](LICENSE)). If not, see
<https://www.gnu.org/licenses/>.
