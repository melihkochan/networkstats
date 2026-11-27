const LOCAL_AGENT_ORIGIN = 'http://127.0.0.1:3845';
const LOCAL_AGENT_WS = 'ws://127.0.0.1:3845/ws';

let activeMode = isRunningOnLocalhost() ? 'local' : 'cloud';
let apiOrigin = isRunningOnLocalhost() ? '' : '';

export function isRunningOnLocalhost() {
  const h = window.location.hostname;
  return h === '127.0.0.1' || h === 'localhost' || h === '[::1]';
}

export function getRuntimeMode() {
  return activeMode; // 'local' | 'bridge' | 'cloud'
}

export function getApiOrigin() {
  return apiOrigin;
}

/**
 * Probes whether the local Kochan NetPulse Agent (127.0.0.1:3845) is reachable.
 * Works both on localhost and from HTTPS Vercel via Private Network Access + CORS!
 */
export async function probeLocalAgent() {
  if (isRunningOnLocalhost()) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1600);
      const r = await fetch('/api/health', { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        if (j?.ok) {
          activeMode = 'local';
          apiOrigin = '';
          return { connected: true, mode: 'local', info: j };
        }
      }
    } catch {}
    activeMode = 'cloud';
    apiOrigin = '';
    return { connected: false, mode: 'cloud' };
  }

  // On Vercel / remote HTTPS domain -> check local 127.0.0.1:3845 agent bridge!
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1400);
    const r = await fetch(`${LOCAL_AGENT_ORIGIN}/api/health`, {
      signal: ctrl.signal,
      cache: 'no-store',
      mode: 'cors'
    });
    clearTimeout(t);
    if (r.ok) {
      const j = await r.json();
      if (j?.ok) {
        activeMode = 'bridge';
        apiOrigin = LOCAL_AGENT_ORIGIN;
        return { connected: true, mode: 'bridge', info: j };
      }
    }
  } catch {}

  activeMode = 'cloud';
  apiOrigin = '';
  return { connected: false, mode: 'cloud' };
}

export async function apiRequest(url, options = {}) {
  const fullUrl = url.startsWith('http') ? url : `${apiOrigin}${url}`;
  const resp = await fetch(fullUrl, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
  if (!resp.ok && data.ok === undefined) {
    return { ...data, ok: false, error: data.error || `HTTP ${resp.status}` };
  }
  return data;
}

export function createTelemetrySocket(onMessage, mode = activeMode) {
  if (mode === 'cloud') {
    return () => {};
  }

  let ws = null;
  let closed = false;
  let retryTimer = null;

  const connect = () => {
    if (closed) return;
    const url =
      mode === 'bridge'
        ? LOCAL_AGENT_WS
        : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;
    ws = new WebSocket(url);

    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        onMessage(parsed);
      } catch {}
    };

    ws.onclose = () => {
      if (!closed) {
        retryTimer = setTimeout(connect, 3000);
      }
    };

    ws.onerror = () => {
      try { ws.close(); } catch {}
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    try { ws?.close(); } catch {}
  };
}
