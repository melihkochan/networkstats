export async function apiRequest(url, options = {}) {
  const resp = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
  if (!resp.ok && data.ok === undefined) {
    return { ...data, ok: false, error: data.error || `HTTP ${resp.status}` };
  }
  return data;
}

export function createTelemetrySocket(onMessage) {
  let ws = null;
  let closed = false;
  let retryTimer = null;

  const connect = () => {
    if (closed) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    ws = new WebSocket(url);

    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        onMessage(parsed);
      } catch {}
    };

    ws.onclose = () => {
      if (!closed) {
        retryTimer = setTimeout(connect, 2500);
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
