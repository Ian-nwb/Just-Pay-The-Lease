import cluster from 'node:cluster';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import tls from 'node:tls';

/*
 * One live SSE stream per signed-in user. Events carry only lightweight change signals (kind + ids)
 * so the browser reloads only what changed through the normal access-checked API routes.
 *
 * Scaling:
 * - Single process: in-memory EventEmitter (zero config).
 * - Node cluster: IPC forwarding via server.js.
 * - Multi-instance: optional Valkey/Redis pub/sub when VALKEY_URL is set.
 */
const bus = new EventEmitter();
bus.setMaxListeners(0);

const CHANNEL = 'jptl:live';
const HEARTBEAT_MS = 20000;

const deliver = ({ userIds, event }) => {
  for (const id of userIds) bus.emit(id, event);
};

if (cluster.isWorker) {
  process.on('message', (message) => {
    if (message?.live) deliver(message.live);
  });
}

/* ── Optional Valkey / Redis RESP2 pub/sub (zero external dependencies) ── */

function encodeResp(args) {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg);
    out += `$${Buffer.byteLength(str)}\r\n${str}\r\n`;
  }
  return out;
}

function connectValkeySocket(rawUrl) {
  const url = new URL(rawUrl);
  const host = url.hostname || '127.0.0.1';
  const port = Number(url.port) || 6379;
  const useTls = url.protocol === 'rediss:';
  const socket = useTls
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });
  socket.setKeepAlive(true, 15000);
  const password = url.password ? decodeURIComponent(url.password) : '';
  const username = url.username ? decodeURIComponent(url.username) : '';
  if (password) {
    socket.write(username ? encodeResp(['AUTH', username, password]) : encodeResp(['AUTH', password]));
  }
  return socket;
}

let valkeyReady = false;
let pubSocket = null;
let subSocket = null;
let reconnectTimer = null;

function startValkeyBridge() {
  const url = process.env.VALKEY_URL?.trim();
  if (!url || process.env.NODE_ENV === 'test') return;
  if (subSocket) return;

  const scheduleReconnect = () => {
    valkeyReady = false;
    subSocket?.destroy();
    pubSocket?.destroy();
    subSocket = null;
    pubSocket = null;
    if (!reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        startValkeyBridge();
      }, 5000);
      reconnectTimer.unref?.();
    }
  };

  try {
    pubSocket = connectValkeySocket(url);
    pubSocket.on('error', (err) => console.warn('[liveEvents] Valkey publish error:', err.message));
    pubSocket.on('close', scheduleReconnect);

    subSocket = connectValkeySocket(url);
    subSocket.on('connect', () => {
      valkeyReady = true;
      subSocket.write(encodeResp(['SUBSCRIBE', CHANNEL]));
    });

    let buffer = '';
    subSocket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      // Parse RESP2 pub/sub message arrays: *3\r\n$7\r\nmessage\r\n$<len>\r\n<channel>\r\n$<len>\r\n<payload>\r\n
      while (true) {
        const marker = buffer.indexOf(`$7\r\nmessage\r\n`);
        if (marker === -1) {
          if (buffer.length > 65536) buffer = buffer.slice(-1024);
          break;
        }
        const afterChannelHeader = buffer.indexOf('\r\n', marker + 13);
        if (afterChannelHeader === -1) break;
        const afterChannel = buffer.indexOf('\r\n', afterChannelHeader + 2);
        if (afterChannel === -1) break;
        const lenStart = afterChannel + 2;
        const lenEnd = buffer.indexOf('\r\n', lenStart);
        if (lenEnd === -1) break;
        const byteLen = Number(buffer.slice(lenStart + 1, lenEnd));
        if (!Number.isFinite(byteLen) || byteLen < 0) {
          buffer = buffer.slice(lenEnd + 2);
          continue;
        }
        const payloadStart = lenEnd + 2;
        const remainingBuf = Buffer.from(buffer.slice(payloadStart), 'utf8');
        if (remainingBuf.length < byteLen + 2) break;
        const payload = remainingBuf.subarray(0, byteLen).toString('utf8');
        buffer = remainingBuf.subarray(byteLen + 2).toString('utf8');
        try {
          const parsed = JSON.parse(payload);
          if (parsed?.userIds && parsed?.event) deliver(parsed);
        } catch {
          // ignore malformed pub/sub message
        }
      }
    });

    subSocket.on('error', (err) => console.warn('[liveEvents] Valkey subscribe error:', err.message));
    subSocket.on('close', scheduleReconnect);
  } catch (err) {
    console.warn('[liveEvents] Invalid VALKEY_URL:', err.message);
    scheduleReconnect();
  }
}

startValkeyBridge();

export function notifyLive(userIds, event) {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map(String))];
  if (!uniqueIds.length) return;
  const live = { userIds: uniqueIds, event };

  if (valkeyReady && pubSocket && !pubSocket.destroyed) {
    try {
      pubSocket.write(encodeResp(['PUBLISH', CHANNEL, JSON.stringify(live)]));
      return;
    } catch {
      // fall back to local delivery
    }
  }

  if (cluster.isWorker && process.connected) process.send({ live });
  else deliver(live);
}

/** Express handler: keeps one SSE connection open per signed-in user. */
export function streamLive(req, res) {
  const userId = String(req.user._id || req.user.id);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const write = (text) => {
    res.write(text);
    res.flush?.(); // flush: compression middleware holds data back otherwise
  };

  const onEvent = (event) => {
    if (event?.compliance) {
      const id = String(event.compliance._id || event.id || '');
      write(`id: ${id}\nevent: compliance-expiration-reminder\ndata: ${JSON.stringify(event.compliance)}\n\n`);
      const { compliance, ...signal } = event;
      write(`data: ${JSON.stringify(signal)}\n\n`);
      return;
    }
    write(`data: ${JSON.stringify(event)}\n\n`);
  };

  write(`event: connected\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`);
  bus.on(userId, onEvent);
  const heartbeat = setInterval(() => write(': heartbeat\n\n'), HEARTBEAT_MS);
  heartbeat.unref?.();

  req.on('close', () => {
    clearInterval(heartbeat);
    bus.off(userId, onEvent);
  });
}

export function stopValkeyBridge() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  valkeyReady = false;
  subSocket?.destroy();
  pubSocket?.destroy();
  subSocket = null;
  pubSocket = null;
}
