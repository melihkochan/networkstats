import { addSpeedHistory, addActionLog } from '../utils/store.js';
import { runPSJson } from '../utils/exec.js';

const CF_DOWN = 'https://speed.cloudflare.com/__down';
const CF_UP = 'https://speed.cloudflare.com/__up';
const FALLBACK_DOWN_URLS = [
  'https://fsn1-speed.hetzner.com/100MB.bin',
  'https://proof.ovh.net/files/10Mb.dat'
];

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': '*/*',
  'Referer': 'https://speed.cloudflare.com/',
  'Origin': 'https://speed.cloudflare.com'
};

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function calcJitter(samples) {
  if (samples.length < 2) return 0;
  let diffs = 0;
  for (let i = 1; i < samples.length; i++) {
    diffs += Math.abs(samples[i] - samples[i - 1]);
  }
  return Math.round((diffs / (samples.length - 1)) * 10) / 10;
}

function gradeBufferbloat(idleMs, downMs, upMs) {
  const maxDelta = Math.max(0, (downMs || idleMs) - idleMs, (upMs || idleMs) - idleMs);
  if (maxDelta < 5) return { grade: 'A+', deltaMs: Math.round(maxDelta), summary: 'Mükemmel! Yük altında neredeyse sıfır gecikme artışı.' };
  if (maxDelta < 30) return { grade: 'A', deltaMs: Math.round(maxDelta), summary: 'Çok iyi — oyun ve görüntülü görüşmelerde akıcı deneyim.' };
  if (maxDelta < 60) return { grade: 'B', deltaMs: Math.round(maxDelta), summary: 'İyi, ancak yoğun indirme/yükleme sırasında hafif ping artışı olabilir.' };
  if (maxDelta < 180) return { grade: 'C', deltaMs: Math.round(maxDelta), summary: 'Orta seviye Bufferbloat — biri video yüklerken veya indirme yaparken oyunda lag hissedilir. Modemde QoS / SQM açmanız önerilir.' };
  if (maxDelta < 380) return { grade: 'D', deltaMs: Math.round(maxDelta), summary: 'Yüksek Bufferbloat! Hat dolduğunda ping ciddi şekilde fırlıyor. Modemde QoS / Akıllı Kuyruk (SQM/CAKE) kesinlikle önerilir.' };
  return { grade: 'F', deltaMs: Math.round(maxDelta), summary: 'Kritik Bufferbloat! Yük altında bağlantı neredeyse tıkanıyor. Modem QoS sınırlaması (indirme/yükleme %90) acil önerilir.' };
}

async function probeHttpLatencyOnce(timeoutMs = 2500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const resp = await fetch(`${CF_DOWN}?bytes=0`, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: BROWSER_HEADERS
    });
    await resp.arrayBuffer();
    clearTimeout(timer);
    if (!resp.ok) return null;
    return performance.now() - t0;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function measureIcmpBaseline(host = '1.1.1.1', count = 6) {
  const script = `
$p = New-Object System.Net.NetworkInformation.Ping
$rtts = @(); $lost = 0
for ($i = 0; $i -lt ${count}; $i++) {
  try {
    $r = $p.Send('${host}', 1200)
    if ($r.Status -eq 'Success') { $rtts += $r.RoundtripTime } else { $lost++ }
  } catch { $lost++ }
  Start-Sleep -Milliseconds 100
}
$p.Dispose()
[PSCustomObject]@{ rtts = @($rtts); lost = $lost } | ConvertTo-Json -Compress
`;
  const res = await runPSJson(script, 10000);
  if (!res.ok || !res.data) return null;
  const rtts = Array.isArray(res.data.rtts) ? res.data.rtts : res.data.rtts != null ? [res.data.rtts] : [];
  if (!rtts.length) return null;
  return {
    medianMs: Math.round(median(rtts) * 10) / 10,
    jitterMs: calcJitter(rtts),
    lossPct: Math.round(((res.data.lost || 0) / count) * 100)
  };
}

/**
 * Full Speed Test + Real Bufferbloat (Idle / Download-Loaded / Upload-Loaded Latency)
 * Uses proper browser headers so Cloudflare Edge returns 200 OK at full line rate,
 * plus automatic fallback mirror if Cloudflare ever throttles!
 */
export async function runSpeedAndBufferbloatTest(onProgress = () => {}) {
  const emit = (payload) => {
    try { onProgress(payload); } catch {}
  };

  emit({ phase: 'idle_ping', progress: 5, message: 'Boşta gecikme (Idle Ping) ve Jitter ölçülüyor...' });

  // Warmup HTTP keep-alive + parallel real ICMP baseline
  const [icmpBase] = await Promise.all([
    measureIcmpBaseline('1.1.1.1', 6),
    probeHttpLatencyOnce(3000)
  ]);

  const idleHttpSamples = [];
  let idleFailures = 0;
  for (let i = 0; i < 8; i++) {
    const ms = await probeHttpLatencyOnce(2500);
    if (ms !== null) idleHttpSamples.push(ms);
    else idleFailures++;
    emit({
      phase: 'idle_ping',
      progress: 8 + Math.round(((i + 1) / 8) * 12),
      livePingMs: ms ? Math.round(ms * 10) / 10 : icmpBase?.medianMs ?? null,
      message: `Boşta ping ölçülüyor (${i + 1}/8)...`
    });
  }

  if (!idleHttpSamples.length && !icmpBase) {
    return {
      ok: false,
      error: 'Hız testi sunucusuna erişilemedi. İnternet bağlantınızı kontrol edin.'
    };
  }

  const idleHttpMs = idleHttpSamples.length ? Math.round(median(idleHttpSamples) * 10) / 10 : (icmpBase?.medianMs ?? 0);
  const idlePingMs = icmpBase?.medianMs ?? idleHttpMs;
  const jitterMs = icmpBase?.jitterMs ?? calcJitter(idleHttpSamples);
  const packetLossPct = icmpBase?.lossPct ?? Math.round((idleFailures / 8) * 100);

  // ====================================================================
  // PHASE 2: MULTI-STREAM DOWNLOAD + CONCURRENT BUFFERBLOAT PROBE
  // ====================================================================
  emit({ phase: 'download', progress: 22, idlePingMs, jitterMs, message: 'İndirme hızı ve yük altında ping ölçülüyor...' });

  // Quick pre-check to pick active fast download source (Cloudflare primary -> Hetzner/OVH fallback)
  let downloadUrlBuilder = (i) => `${CF_DOWN}?bytes=25000000&measId=${Date.now()}_${i}`;
  let activeServerLabel = 'Cloudflare Edge (İstanbul / En Yakın)';
  try {
    const testR = await fetch(`${CF_DOWN}?bytes=200000`, { headers: BROWSER_HEADERS, cache: 'no-store' });
    if (!testR.ok) {
      downloadUrlBuilder = () => FALLBACK_DOWN_URLS[0];
      activeServerLabel = 'Hetzner Avrupa (Yedek Sunucu)';
    } else {
      await testR.arrayBuffer();
    }
  } catch {
    downloadUrlBuilder = () => FALLBACK_DOWN_URLS[0];
    activeServerLabel = 'Hetzner Avrupa (Yedek Sunucu)';
  }

  const downloadDurationMs = 7000;
  const dlStart = performance.now();
  let dlBytes = 0;
  let dlDone = false;
  let peakDownloadMbps = 0;
  const dlSamples = [];
  const dlLoadedPings = [];
  const dlControllers = [];

  const dlPingLoop = (async () => {
    while (!dlDone) {
      const ms = await probeHttpLatencyOnce(2200);
      if (ms !== null) dlLoadedPings.push(ms);
      await new Promise((r) => setTimeout(r, 220));
    }
  })();

  let lastBytes = 0;
  let lastTick = dlStart;
  const dlTicker = setInterval(() => {
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    const elapsed = now - dlStart;
    if (dt > 0.18) {
      const instMbps = Math.round((((dlBytes - lastBytes) * 8) / dt / 1_000_000) * 10) / 10;
      const avgMbps = Math.round(((dlBytes * 8) / (elapsed / 1000) / 1_000_000) * 10) / 10;
      if (instMbps > peakDownloadMbps) peakDownloadMbps = instMbps;
      dlSamples.push({ t: Math.round(elapsed / 100) / 10, mbps: instMbps });
      lastBytes = dlBytes;
      lastTick = now;
      const latestPing = dlLoadedPings.length ? Math.round(dlLoadedPings[dlLoadedPings.length - 1] * 10) / 10 : idleHttpMs;
      emit({
        phase: 'download',
        progress: Math.min(58, 22 + Math.round((elapsed / downloadDurationMs) * 36)),
        liveDownloadMbps: instMbps,
        avgDownloadMbps: avgMbps,
        livePingMs: latestPing,
        message: `İndirme: ${instMbps} Mbps (Ort: ${avgMbps} Mbps) | Yük Altında Ping: ${latestPing} ms`
      });
    }
  }, 320);

  const dlWorker = async (workerIdx) => {
    let seq = 0;
    while (!dlDone) {
      const ctrl = new AbortController();
      dlControllers.push(ctrl);
      try {
        const resp = await fetch(downloadUrlBuilder(`${workerIdx}_${seq++}`), {
          signal: ctrl.signal,
          cache: 'no-store',
          headers: BROWSER_HEADERS
        });
        if (!resp.ok || !resp.body) {
          // Switch to fallback mirror on first error
          if (activeServerLabel.startsWith('Cloudflare')) {
            downloadUrlBuilder = () => FALLBACK_DOWN_URLS[0];
            activeServerLabel = 'Hetzner Avrupa (Yedek Sunucu)';
            continue;
          }
          break;
        }
        const reader = resp.body.getReader();
        while (!dlDone) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) dlBytes += value.byteLength;
        }
      } catch {
        break;
      }
    }
  };

  setTimeout(() => {
    dlDone = true;
    for (const c of dlControllers) {
      try { c.abort(); } catch {}
    }
  }, downloadDurationMs);

  await Promise.allSettled([dlWorker(0), dlWorker(1), dlWorker(2), dlWorker(3), dlPingLoop]);
  clearInterval(dlTicker);

  const dlTotalSec = Math.max(0.5, (performance.now() - dlStart) / 1000);
  // Use steady-state median of samples if available (excludes TCP slow-start first 0.5s!) or overall average
  const steadyDl = dlSamples.slice(2).map((s) => s.mbps).filter((v) => v > 0);
  const rawAvgDl = Math.round(((dlBytes * 8) / dlTotalSec / 1_000_000) * 10) / 10;
  const downloadMbps = steadyDl.length >= 4 ? Math.max(rawAvgDl, Math.round(median(steadyDl) * 10) / 10) : rawAvgDl;

  // Compute loaded ping delta relative to HTTP baseline so ICMP vs HTTP delta is apples-to-apples!
  const dlHttpLoaded = dlLoadedPings.length ? median(dlLoadedPings) : idleHttpMs;
  const dlDelta = Math.max(0, dlHttpLoaded - idleHttpMs);
  const downloadPingMs = Math.round((idlePingMs + dlDelta) * 10) / 10;

  await new Promise((r) => setTimeout(r, 450));

  // ====================================================================
  // PHASE 3: MULTI-STREAM UPLOAD + CONCURRENT BUFFERBLOAT PROBE
  // ====================================================================
  emit({
    phase: 'upload',
    progress: 62,
    downloadMbps,
    downloadPingMs,
    message: 'Yükleme hızı ve yükleme Bufferbloat ölçülüyor...'
  });

  const uploadDurationMs = 5500;
  const upStart = performance.now();
  let upBytes = 0;
  let upDone = false;
  const upSamples = [];
  const upLoadedPings = [];
  const upControllers = [];
  const chunkSize = 1024 * 1024;
  const uploadPayload = new Uint8Array(chunkSize);
  for (let i = 0; i < chunkSize; i += 257) uploadPayload[i] = i & 0xff;

  const upPingLoop = (async () => {
    while (!upDone) {
      const ms = await probeHttpLatencyOnce(2500);
      if (ms !== null) upLoadedPings.push(ms);
      await new Promise((r) => setTimeout(r, 260));
    }
  })();

  let lastUpBytes = 0;
  let lastUpTick = upStart;
  const upTicker = setInterval(() => {
    const now = performance.now();
    const dt = (now - lastUpTick) / 1000;
    const elapsed = now - upStart;
    if (dt > 0.2) {
      const instMbps = Math.round((((upBytes - lastUpBytes) * 8) / dt / 1_000_000) * 10) / 10;
      const avgMbps = Math.round(((upBytes * 8) / (elapsed / 1000) / 1_000_000) * 10) / 10;
      upSamples.push({ t: Math.round(elapsed / 100) / 10, mbps: instMbps || avgMbps });
      lastUpBytes = upBytes;
      lastUpTick = now;
      const latestPing = upLoadedPings.length ? Math.round(upLoadedPings[upLoadedPings.length - 1] * 10) / 10 : idleHttpMs;
      emit({
        phase: 'upload',
        progress: Math.min(96, 62 + Math.round((elapsed / uploadDurationMs) * 34)),
        liveUploadMbps: instMbps || avgMbps,
        avgUploadMbps: avgMbps,
        livePingMs: latestPing,
        message: `Yükleme: ${avgMbps} Mbps | Yük Altında Ping: ${latestPing} ms`
      });
    }
  }, 350);

  const upWorker = async () => {
    while (!upDone) {
      const ctrl = new AbortController();
      upControllers.push(ctrl);
      try {
        const resp = await fetch(CF_UP, {
          method: 'POST',
          body: uploadPayload,
          signal: ctrl.signal,
          headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/octet-stream' }
        });
        if (resp.ok) upBytes += chunkSize;
        else break;
      } catch {
        break;
      }
    }
  };

  setTimeout(() => {
    upDone = true;
    for (const c of upControllers) {
      try { c.abort(); } catch {}
    }
  }, uploadDurationMs);

  await Promise.allSettled([upWorker(), upWorker(), upWorker(), upPingLoop]);
  clearInterval(upTicker);

  const upTotalSec = Math.max(0.5, (performance.now() - upStart) / 1000);
  const uploadMbps = Math.round(((upBytes * 8) / upTotalSec / 1_000_000) * 10) / 10;
  const upHttpLoaded = upLoadedPings.length ? median(upLoadedPings) : idleHttpMs;
  const upDelta = Math.max(0, upHttpLoaded - idleHttpMs);
  const uploadPingMs = Math.round((idlePingMs + upDelta) * 10) / 10;

  const bb = gradeBufferbloat(idlePingMs, downloadPingMs, uploadPingMs);

  const result = {
    ok: true,
    testedAt: new Date().toISOString(),
    hourOfDay: new Date().getHours(),
    server: activeServerLabel,
    downloadMbps,
    peakDownloadMbps: Math.max(downloadMbps, peakDownloadMbps),
    uploadMbps,
    idlePingMs,
    downloadPingMs,
    uploadPingMs,
    jitterMs,
    packetLossPct,
    bufferbloatGrade: bb.grade,
    bufferbloatDeltaMs: bb.deltaMs,
    bufferbloatSummary: bb.summary,
    downloadCurve: dlSamples,
    uploadCurve: upSamples
  };

  addSpeedHistory(result);
  addActionLog(
    'Hız & Bufferbloat Testi',
    'success',
    `↓ ${downloadMbps} Mbps | ↑ ${uploadMbps} Mbps | Ping ${idlePingMs}ms | Bufferbloat: ${bb.grade}`
  );
  emit({ phase: 'done', progress: 100, result, message: 'Test tamamlandı!' });
  return result;
}
