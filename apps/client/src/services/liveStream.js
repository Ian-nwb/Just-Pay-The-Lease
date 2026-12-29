import { useEffect, useRef } from 'react';
import { notificationApi, tokenStorage } from './api';

/*
 * One shared Server-Sent Events connection per signed-in browser tab.
 * Components subscribe to specific event kinds and reload only what changed.
 * Automatically reconnects with exponential backoff (handles Render free-tier sleep)
 * and runs a slow 3-minute safety sync while visible in case a drop went unnoticed.
 */
const SAFETY_SYNC_MS = 3 * 60 * 1000;
const listeners = new Set();
let activeController = null;
let safetyTimer = null;

function dispatch(event) {
  listeners.forEach((fn) => {
    try { fn(event); } catch { /* ignore subscriber error */ }
  });
}

async function runConnection() {
  const controller = new AbortController();
  activeController = controller;
  let wait = 1000;

  while (!controller.signal.aborted) {
    if (!tokenStorage.getToken()) break;
    try {
      await notificationApi.streamLive({
        signal: controller.signal,
        onOpen: () => {
          wait = 1000;
          dispatch({ kind: 'sync', reason: 'connected' });
        },
        onEvent: (name, data) => {
          if (name === 'connected') return;
          if (name === 'compliance-expiration-reminder') {
            dispatch({ kind: 'compliance', notification: data });
            return;
          }
          if (data && typeof data === 'object') dispatch(data);
        },
      });
    } catch {
      // Offline, waking from sleep, or server restarting — retry below.
    }
    if (controller.signal.aborted || !tokenStorage.getToken()) break;
    await new Promise((resolve) => { setTimeout(resolve, wait); });
    wait = Math.min(wait * 2, 30000);
  }

  if (activeController === controller) activeController = null;
}

function stopConnection() {
  activeController?.abort();
  activeController = null;
  if (safetyTimer) {
    clearInterval(safetyTimer);
    safetyTimer = null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('jptl-session-expired', stopConnection);
}

/** Subscribe to the shared live SSE stream. Returns an unsubscribe function. */
export function subscribeLive(listener) {
  listeners.add(listener);
  if (!activeController && tokenStorage.getToken()) {
    runConnection();
    safetyTimer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        dispatch({ kind: 'sync', reason: 'safety' });
      }
    }, SAFETY_SYNC_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stopConnection();
  };
}

/**
 * React hook: runs `handler(event)` whenever a live SSE event matching `kinds` arrives.
 * Pass `kinds = null` to receive all events.
 */
export function useLiveEvent(kinds, handler, enabled = true) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const kindKey = Array.isArray(kinds) ? kinds.join(',') : (kinds || '*');

  useEffect(() => {
    if (!enabled) return undefined;
    const allowed = kindKey === '*' ? null : new Set(kindKey.split(','));
    return subscribeLive((event) => {
      if (!allowed || allowed.has(event?.kind)) {
        handlerRef.current?.(event);
      }
    });
  }, [enabled, kindKey]);
}
