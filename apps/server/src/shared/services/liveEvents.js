import cluster from 'node:cluster';
import { EventEmitter } from 'node:events';

/*
 * Tells signed-in browsers that something changed, so they can reload it. Events carry only ids:
 * the browser fetches the content through the normal routes, which check access.
 * With several worker processes, server.js passes each event on to all of them.
 */
const bus = new EventEmitter();
bus.setMaxListeners(0);

const deliver = ({ userIds, event }) => userIds.forEach((id) => bus.emit(id, event));
if (cluster.isWorker) process.on('message', (message) => { if (message?.live) deliver(message.live); });

export function notifyLive(userIds, event) {
  const live = { userIds: [...new Set(userIds.filter(Boolean).map(String))], event };
  if (cluster.isWorker && process.connected) process.send({ live });
  else deliver(live);
}

/** Express handler: keeps the connection open and writes this user's events to it. */
export function streamLive(req, res) {
  const userId = String(req.user._id || req.user.id);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  const write = (text) => { res.write(text); res.flush?.(); }; // flush: the compression middleware holds data back
  const onEvent = (event) => write(`data: ${JSON.stringify(event)}\n\n`);
  write(': connected\n\n');
  bus.on(userId, onEvent);
  const heartbeat = setInterval(() => write(': heartbeat\n\n'), 20000);
  req.on('close', () => { clearInterval(heartbeat); bus.off(userId, onEvent); });
}
