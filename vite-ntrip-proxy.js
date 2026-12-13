// Vite plugin: NTRIP proxy for the dev and preview servers.
//
// Browsers can't fetch from NTRIP casters (no CORS, plain HTTP, custom headers).
// gnss-js/ntrip therefore sends its requests to a proxy URL and names the real caster
// in the X-Ntrip-Host / X-Ntrip-Port headers. This middleware serves that protocol at
// /ntrip-proxy on the same origin as the app, so the browser applies no CORS rules.
//
// It talks to the caster over a raw TCP socket, because Node's HTTP client rejects the
// non-HTTP replies of NTRIP 1.0 ("ICY 200 OK", "SOURCETABLE 200 OK").
//
// Only available with `npm run dev` / `npm run preview`, not in the static build.
import net from 'node:net';

const PREFIX = '/ntrip-proxy';
const USER_AGENT = 'NTRIP gnss-js/1.0 (WebTerminal dev proxy)';
const TIMEOUT_MS = 30_000;
const HEADER_LIMIT = 16_384;

/** Decodes an HTTP chunked transfer-encoded body (NTRIP 2.0 streams). */
class Dechunker {
  /** @type {'size' | 'data' | 'crlf' | 'end'} */
  state = 'size';
  line = '';
  remaining = 0;

  /** @param {Buffer} chunk @returns {Buffer[]} */
  push(chunk) {
    const out = [];
    let i = 0;
    while (i < chunk.length && this.state !== 'end') {
      if (this.state === 'size') {
        const b = chunk[i++];
        if (b === 0x0a) {
          const size = parseInt(this.line.split(';')[0].trim(), 16);
          this.line = '';
          if (!Number.isFinite(size)) throw new Error('invalid chunked encoding');
          if (size === 0) this.state = 'end';
          else {
            this.remaining = size;
            this.state = 'data';
          }
        } else if (b !== 0x0d) {
          this.line += String.fromCharCode(b);
          if (this.line.length > 64) throw new Error('invalid chunked encoding');
        }
      } else if (this.state === 'data') {
        const take = Math.min(this.remaining, chunk.length - i);
        out.push(chunk.subarray(i, i + take));
        i += take;
        this.remaining -= take;
        if (this.remaining === 0) this.state = 'crlf';
      } else if (chunk[i++] === 0x0a) {
        this.state = 'size';
      }
    }
    return out;
  }
}

/** @param {import('node:http').ServerResponse} res @param {number} status @param {string} message */
function sendError(res, status, message) {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.writeHead(status, { 'content-type': 'text/plain' });
  res.end(message);
}

/**
 * Interprets the caster's reply header.
 * @param {string} head header text including the terminating empty line
 * @param {boolean} isMountpoint request was for a mountpoint, not the sourcetable
 */
function parseReply(head, isMountpoint) {
  const lines = head.split('\r\n');
  const statusLine = lines[0];
  /** @type {Record<string, string>} */
  const headers = {};
  for (const line of lines.slice(1)) {
    const colon = line.indexOf(':');
    if (colon > 0) headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }

  let status;
  let contentType = headers['content-type'] ?? 'application/octet-stream';
  if (statusLine.startsWith('ICY 200')) {
    status = 200; // NTRIP 1.0 stream
  } else if (statusLine.startsWith('SOURCETABLE 200')) {
    status = 200; // NTRIP 1.0 sourcetable
    contentType = 'gnss/sourcetable';
  } else {
    status = Number(/^HTTP\/1\.[01] (\d{3})/.exec(statusLine)?.[1]) || 502;
  }
  // A missing mountpoint is answered with the sourcetable instead of an error.
  if (isMountpoint && status === 200 && contentType.includes('sourcetable')) status = 404;

  return { status, contentType, chunked: /chunked/i.test(headers['transfer-encoding'] ?? '') };
}

/** @type {import('connect').NextHandleFunction} */
function ntripProxy(req, res) {
  if (req.method !== 'GET') return sendError(res, 405, 'Only GET is supported');

  const host = String(req.headers['x-ntrip-host'] ?? '').trim().toLowerCase();
  const port = Number(req.headers['x-ntrip-port']);
  if (!/^[a-z0-9.-]+$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    return sendError(res, 400, 'Missing or invalid X-Ntrip-Host / X-Ntrip-Port');
  }

  // Connect strips the mount prefix, so req.url is the caster path ("/" or "/MOUNTPOINT").
  const path = req.url && /^\/[!-~]*$/.test(req.url) ? req.url : '/';
  const isMountpoint = path !== '/';

  const lines = [
    `GET ${path} HTTP/1.1`,
    `Host: ${host}:${port}`,
    // Browsers don't let pages set User-Agent; casters often require it to start with "NTRIP".
    `User-Agent: ${USER_AGENT}`,
    'Accept: */*',
    'Connection: close',
  ];
  const version = req.headers['ntrip-version'];
  if (version === 'Ntrip/2.0') lines.push('Ntrip-Version: Ntrip/2.0');
  if (typeof req.headers.authorization === 'string') lines.push(`Authorization: ${req.headers.authorization}`);

  const socket = net.connect({ host, port });
  socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('caster timed out')));
  socket.on('connect', () => socket.write(lines.join('\r\n') + '\r\n\r\n'));
  socket.on('error', (err) => sendError(res, 502, `NTRIP caster ${host}:${port}: ${err.message}`));
  socket.on('close', () => {
    if (!res.headersSent) sendError(res, 502, `NTRIP caster ${host}:${port} closed the connection`);
    else res.end();
  });
  // Browser aborted (Disconnect) or went away: close the caster connection.
  res.on('close', () => socket.destroy());

  let header = Buffer.alloc(0);
  /** @type {Dechunker | null} */
  let dechunker = null;
  let streaming = false;

  /** @param {Buffer} data */
  const forward = (data) => {
    for (const part of dechunker ? dechunker.push(data) : [data]) if (part.length) res.write(part);
  };

  socket.on('data', (data) => {
    try {
      if (streaming) return forward(data);

      header = Buffer.concat([header, data]);
      const text = header.toString('latin1');
      let end;
      if (text.startsWith('ICY 200 OK\r\n') && !text.startsWith('ICY 200 OK\r\n\r\n')) {
        // NTRIP 1.0 streams may start right after the status line, without an empty line.
        if (header.length < 14) return;
        end = 12;
      } else {
        const blank = text.indexOf('\r\n\r\n');
        if (blank === -1) {
          if (header.length > HEADER_LIMIT) socket.destroy(new Error('invalid reply'));
          return;
        }
        end = blank + 4;
      }

      const reply = parseReply(text.slice(0, end), isMountpoint);
      if (reply.chunked) dechunker = new Dechunker();
      streaming = true;
      res.writeHead(reply.status, { 'content-type': reply.contentType, 'cache-control': 'no-store' });
      const rest = header.subarray(end);
      header = Buffer.alloc(0);
      if (rest.length) forward(rest);
    } catch (err) {
      socket.destroy(/** @type {Error} */ (err));
    }
  });
}

/** @returns {import('vite').Plugin} */
export function ntripProxyPlugin() {
  return {
    name: 'ntrip-proxy',
    configureServer(server) {
      server.middlewares.use(PREFIX, ntripProxy);
    },
    configurePreviewServer(server) {
      server.middlewares.use(PREFIX, ntripProxy);
    },
  };
}
