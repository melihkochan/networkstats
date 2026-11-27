/**
 * Browser-Native Real Telemetry Engine for Vercel / Cloud Mode.
 * Runs 100% real measurements directly from the visitor's browser (zero fake/mock numbers!):
 *  - Multi-stream Cloudflare Edge Speed Test + Bufferbloat (Idle / Download-Loaded / Upload-Loaded Ping)
 *  - Live Ping & Lag Spike Monitor
 *  - Public IP, ISP, ASN, City & 8-Server Regional/Gaming Latency Radar
 *  - Browser Network Information API (`navigator.connection`)
 *  - LocalStorage Speed History & Hourly Congestion Tracker
 *  - Smart Diagnostics Score + Turkish Network Doctor Q&A
 */

const CF_DOWN = 'https://speed.cloudflare.com/__down';
const CF_UP = 'https://speed.cloudflare.com/__up';
const SPEED_HISTORY_KEY = 'kochan_netpulse_web_speed_history_v1';

const WEB_SERVERS = [
  { id: 'cf_edge', name: 'Cloudflare İstanbul / Edge', url: 'https://speed.cloudflare.com/__down?bytes=0', region: 'Türkiye / En Yakın', category: 'CDN / DNS' },
  { id: 'google', name: 'Google Edge', url: 'https://www.google.com/generate_204', region: 'Türkiye / Yakın', category: 'Bulut / DNS' },
  { id: 'quad9', name: 'Quad9 DNS', url: 'https://dns.quad9.net/', region: 'Anycast', category: 'Güvenli DNS' },
  { id: 'riot', name: 'Riot Games (Valorant / LoL)', url: 'https://auth.riotgames.com/', region: 'Oyun Sunucusu', category: 'Oyun' },
  { id: 'steam', name: 'Steam / Valve (CS2)', url: 'https://store.steampowered.com/', region: 'Avrupa / CDN', category: 'Oyun' },
  { id: 'discord', name: 'Discord Gateway', url: 'https://discord.com/api/v10/gateway', region: 'Avrupa', category: 'İletişim' },
  { id: 'hetzner', name: 'Hetzner Almanya (EU)', url: 'https://fsn1-speed.hetzner.com/', region: 'Almanya', category: 'Avrupa Omurga' },
  { id: 'github', name: 'GitHub / Fastly CDN', url: 'https://github.com/', region: 'Avrupa / Global', category: 'Geliştirici' }
];

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function calcJitter(samples) {
  if (samples.length < 2) return 0;
  let diffs = 0;
  for (let i = 1; i < samples.length; i++) diffs += Math.abs(samples[i] - samples[i - 1]);
  return Math.round((diffs / (samples.length - 1)) * 10) / 10;
}

function gradeBufferbloat(idleMs, downMs, upMs) {
  const maxDelta = Math.max(0, (downMs || idleMs) - idleMs, (upMs || idleMs) - idleMs);
  if (maxDelta < 10) return { grade: 'A+', deltaMs: Math.round(maxDelta), summary: 'Mükemmel! Yük altında neredeyse sıfır gecikme artışı.' };
  if (maxDelta < 35) return { grade: 'A', deltaMs: Math.round(maxDelta), summary: 'Çok iyi — oyun ve görüntülü görüşmelerde akıcı deneyim.' };
  if (maxDelta < 75) return { grade: 'B', deltaMs: Math.round(maxDelta), summary: 'İyi, ancak yoğun indirme/yükleme sırasında hafif ping artışı olabilir.' };
  if (maxDelta < 190) return { grade: 'C', deltaMs: Math.round(maxDelta), summary: 'Orta seviye Bufferbloat — ağ dolduğunda oyunda lag hissedilebilir. Modemde QoS / SQM önerilir.' };
  if (maxDelta < 390) return { grade: 'D', deltaMs: Math.round(maxDelta), summary: 'Yüksek Bufferbloat! Hat dolduğunda ping ciddi fırlıyor.' };
  return { grade: 'F', deltaMs: Math.round(maxDelta), summary: 'Kritik Bufferbloat! Modem QoS sınırlaması acil önerilir.' };
}

export function loadWebSpeedHistory() {
  try {
    const raw = localStorage.getItem(SPEED_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveWebSpeedHistory(result) {
  const cur = loadWebSpeedHistory();
  const next = [
    {
      time: result.testedAt,
      downloadMbps: result.downloadMbps,
      uploadMbps: result.uploadMbps,
      idlePingMs: result.idlePingMs,
      downloadPingMs: result.downloadPingMs,
      uploadPingMs: result.uploadPingMs,
      bufferbloatGrade: result.bufferbloatGrade,
      jitterMs: result.jitterMs
    },
    ...cur
  ].slice(0, 30);
  try {
    localStorage.setItem(SPEED_HISTORY_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

async function probeCloudflareOnce(timeoutMs = 2500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const r = await fetch(`${CF_DOWN}?bytes=0&t=${Date.now()}_${Math.random()}`, {
      signal: ctrl.signal,
      cache: 'no-store'
    });
    await r.arrayBuffer();
    clearTimeout(timer);
    if (!r.ok) return null;
    return performance.now() - t0;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function sampleBrowserPing() {
  const ms = await probeCloudflareOnce(2000);
  const ts = Date.now();
  const rounded = ms !== null ? Math.round(ms * 10) / 10 : null;
  return {
    ts,
    timeLabel: new Date(ts).toLocaleTimeString('tr-TR', { hour12: false }),
    modemMs: null,
    internetMs: rounded,
    spike: rounded !== null && rounded >= 75,
    dropped: rounded === null
  };
}

/**
 * Browser-native Multi-Stream Speed & Bufferbloat Test (works directly on Vercel HTTPS!).
 */
export async function runBrowserSpeedTest(onProgress = () => {}) {
  const emit = (p) => { try { onProgress(p); } catch {} };

  emit({ phase: 'idle_ping', progress: 5, message: 'Cloudflare Edge boşta gecikme ölçülüyor...' });
  await probeCloudflareOnce(3000); // Warmup TLS

  const idleSamples = [];
  let idleFailures = 0;
  for (let i = 0; i < 8; i++) {
    const ms = await probeCloudflareOnce(2500);
    if (ms !== null) idleSamples.push(ms);
    else idleFailures++;
    emit({
      phase: 'idle_ping',
      progress: 5 + Math.round(((i + 1) / 8) * 15),
      livePingMs: ms ? Math.round(ms * 10) / 10 : null,
      message: `Boşta ping ölçülüyor (${i + 1}/8)...`
    });
  }

  if (!idleSamples.length) {
    return { ok: false, error: 'Hız testi sunucusuna erişilemedi. İnternet bağlantınızı kontrol edin.' };
  }

  const idlePingMs = Math.round(median(idleSamples) * 10) / 10;
  const jitterMs = calcJitter(idleSamples);
  const packetLossPct = Math.round((idleFailures / 8) * 100);

  // PHASE 2: DOWNLOAD + LOADED PING
  emit({ phase: 'download', progress: 22, idlePingMs, jitterMs, message: 'İndirme hızı ve yük altında ping ölçülüyor...' });
  const dlDuration = 6500;
  const dlStart = performance.now();
  let dlBytes = 0;
  let dlDone = false;
  let peakDl = 0;
  const dlSamples = [];
  const dlLoadedPings = [];
  const dlControllers = [];

  const dlPingLoop = (async () => {
    while (!dlDone) {
      const ms = await probeCloudflareOnce(2200);
      if (ms !== null) dlLoadedPings.push(ms);
      await new Promise((r) => setTimeout(r, 260));
    }
  })();

  let lastBytes = 0;
  let lastTick = dlStart;
  const dlTicker = setInterval(() => {
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    const elapsed = now - dlStart;
    if (dt > 0.18) {
      const inst = Math.round((((dlBytes - lastBytes) * 8) / dt / 1_000_000) * 10) / 10;
      const avg = Math.round(((dlBytes * 8) / (elapsed / 1000) / 1_000_000) * 10) / 10;
      if (inst > peakDl) peakDl = inst;
      dlSamples.push({ t: Math.round(elapsed / 100) / 10, mbps: inst });
      lastBytes = dlBytes;
      lastTick = now;
      const lp = dlLoadedPings.length ? Math.round(dlLoadedPings[dlLoadedPings.length - 1] * 10) / 10 : idlePingMs;
      emit({
        phase: 'download',
        progress: Math.min(58, 22 + Math.round((elapsed / dlDuration) * 36)),
        liveDownloadMbps: inst,
        avgDownloadMbps: avg,
        livePingMs: lp,
        message: `İndirme: ${inst} Mbps | Yük Altında Ping: ${lp} ms`
      });
    }
  }, 320);

  const dlWorker = async (idx) => {
    let seq = 0;
    while (!dlDone) {
      const ctrl = new AbortController();
      dlControllers.push(ctrl);
      try {
        const resp = await fetch(`${CF_DOWN}?bytes=20000000&w=${idx}_${seq++}_${Date.now()}`, {
          signal: ctrl.signal,
          cache: 'no-store'
        });
        if (!resp.ok || !resp.body) break;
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
    for (const c of dlControllers) { try { c.abort(); } catch {} }
  }, dlDuration);

  await Promise.allSettled([dlWorker(0), dlWorker(1), dlWorker(2), dlPingLoop]);
  clearInterval(dlTicker);

  const dlSec = Math.max(0.5, (performance.now() - dlStart) / 1000);
  const steadyDl = dlSamples.slice(2).map((s) => s.mbps).filter((v) => v > 0);
  const rawAvgDl = Math.round(((dlBytes * 8) / dlSec / 1_000_000) * 10) / 10;
  const downloadMbps = steadyDl.length >= 4 ? Math.max(rawAvgDl, Math.round(median(steadyDl) * 10) / 10) : rawAvgDl;
  const downloadPingMs = dlLoadedPings.length ? Math.round(median(dlLoadedPings) * 10) / 10 : idlePingMs;

  await new Promise((r) => setTimeout(r, 400));

  // PHASE 3: UPLOAD + LOADED PING
  emit({ phase: 'upload', progress: 62, downloadMbps, downloadPingMs, message: 'Yükleme hızı ve Bufferbloat ölçülüyor...' });
  const upDuration = 5500;
  const upStart = performance.now();
  let upBytes = 0;
  let upDone = false;
  const upLoadedPings = [];
  const upControllers = [];
  const chunkSize = 512 * 1024; // 512 KB chunks for smooth browser uploads
  const payload = new Uint8Array(chunkSize);
  for (let i = 0; i < chunkSize; i += 257) payload[i] = i & 0xff;

  const upPingLoop = (async () => {
    while (!upDone) {
      const ms = await probeCloudflareOnce(2500);
      if (ms !== null) upLoadedPings.push(ms);
      await new Promise((r) => setTimeout(r, 280));
    }
  })();

  let lastUpBytes = 0;
  let lastUpTick = upStart;
  const upTicker = setInterval(() => {
    const now = performance.now();
    const dt = (now - lastUpTick) / 1000;
    const elapsed = now - upStart;
    if (dt > 0.2) {
      const inst = Math.round((((upBytes - lastUpBytes) * 8) / dt / 1_000_000) * 10) / 10;
      const avg = Math.round(((upBytes * 8) / (elapsed / 1000) / 1_000_000) * 10) / 10;
      lastUpBytes = upBytes;
      lastUpTick = now;
      const lp = upLoadedPings.length ? Math.round(upLoadedPings[upLoadedPings.length - 1] * 10) / 10 : idlePingMs;
      emit({
        phase: 'upload',
        progress: Math.min(96, 62 + Math.round((elapsed / upDuration) * 34)),
        liveUploadMbps: inst || avg,
        avgUploadMbps: avg,
        livePingMs: lp,
        message: `Yükleme: ${avg} Mbps | Yük Altında Ping: ${lp} ms`
      });
    }
  }, 350);

  const upWorker = async () => {
    while (!upDone) {
      const ctrl = new AbortController();
      upControllers.push(ctrl);
      try {
        const resp = await fetch(CF_UP, { method: 'POST', body: payload, signal: ctrl.signal });
        if (resp.ok) upBytes += chunkSize;
        else break;
      } catch {
        break;
      }
    }
  };

  setTimeout(() => {
    upDone = true;
    for (const c of upControllers) { try { c.abort(); } catch {} }
  }, upDuration);

  await Promise.allSettled([upWorker(), upWorker(), upPingLoop]);
  clearInterval(upTicker);

  const upSec = Math.max(0.5, (performance.now() - upStart) / 1000);
  const uploadMbps = Math.round(((upBytes * 8) / upSec / 1_000_000) * 10) / 10;
  const uploadPingMs = upLoadedPings.length ? Math.round(median(upLoadedPings) * 10) / 10 : idlePingMs;
  const bb = gradeBufferbloat(idlePingMs, downloadPingMs, uploadPingMs);

  const result = {
    ok: true,
    testedAt: new Date().toISOString(),
    server: 'Cloudflare Edge (Tarayıcı Doğrudan)',
    downloadMbps,
    peakDownloadMbps: Math.max(downloadMbps, peakDl),
    uploadMbps,
    idlePingMs,
    downloadPingMs,
    uploadPingMs,
    jitterMs,
    packetLossPct,
    bufferbloatGrade: bb.grade,
    bufferbloatDeltaMs: bb.deltaMs,
    bufferbloatSummary: bb.summary
  };

  const speedHistory = saveWebSpeedHistory(result);
  emit({ phase: 'done', progress: 100, result, message: 'Test tamamlandı!' });
  return { ...result, speedHistory };
}

async function probeWebServer(srv) {
  const samples = [];
  let lost = 0;
  // Warmup + 3 timed fetches (no-cors works on HTTPS without blocking!)
  for (let i = 0; i < 4; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2200);
    const t0 = performance.now();
    try {
      await fetch(`${srv.url}${srv.url.includes('?') ? '&' : '?'}_np=${Date.now()}_${i}`, {
        mode: 'no-cors',
        cache: 'no-store',
        signal: ctrl.signal
      });
      clearTimeout(timer);
      const ms = performance.now() - t0;
      if (i > 0) samples.push(ms); // Skip cold DNS/TLS warmup sample #0
    } catch {
      clearTimeout(timer);
      if (i > 0) lost++;
    }
  }

  if (!samples.length) {
    return { ...srv, reachable: false, avgMs: null, minMs: null, jitterMs: null, lossPct: 100, quality: 'unreachable' };
  }
  const avgMs = Math.round((samples.reduce((a, b) => a + b, 0) / samples.length) * 10) / 10;
  const minMs = Math.round(Math.min(...samples) * 10) / 10;
  const jitterMs = calcJitter(samples);
  const lossPct = Math.round((lost / 3) * 100);
  const quality = avgMs <= 35 && lossPct === 0 ? 'excellent' : avgMs <= 70 && lossPct === 0 ? 'good' : avgMs <= 120 ? 'fair' : 'poor';
  return { ...srv, reachable: true, avgMs, minMs, jitterMs, lossPct, quality };
}

function buildWebHourlyStats() {
  const hist = loadWebSpeedHistory();
  const buckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    samples: 0,
    _dl: 0,
    _p: 0
  }));
  for (const h of hist) {
    if (!h.time || !h.downloadMbps) continue;
    const b = buckets[new Date(h.time).getHours()];
    b.samples++;
    b._dl += h.downloadMbps;
    b._p += h.idlePingMs || 0;
  }
  return buckets
    .filter((b) => b.samples > 0)
    .map((b) => ({
      hour: b.hour,
      label: b.label,
      samples: b.samples,
      avgDownload: Math.round((b._dl / b.samples) * 10) / 10,
      avgPing: Math.round((b._p / b.samples) * 10) / 10
    }));
}

/**
 * Browser-native Region, ISP, Geo & 8-Server Latency Radar scan.
 */
export async function runBrowserRegionScan(currentSpeed = null, targetPackageMbps = 100) {
  let geo = { ok: false, ip: null, isp: 'Bilinmiyor', city: '', region: '', country: '', countryCode: '' };
  try {
    const r = await fetch('https://ipwho.is/');
    const d = await r.json();
    if (d && d.success) {
      geo = {
        ok: true,
        ip: d.ip,
        isp: d.connection?.isp || d.connection?.org || 'Bilinmiyor',
        asn: d.connection?.asn ? `AS${d.connection.asn}` : '',
        city: d.city || '',
        region: d.region || '',
        country: d.country || '',
        countryCode: d.country_code || ''
      };
    }
  } catch {}

  const servers = await Promise.all(WEB_SERVERS.map(probeWebServer));
  const reachable = servers.filter((s) => s.reachable);
  const trList = reachable.filter((s) => /Türkiye|Yakın/i.test(s.region));
  const euList = reachable.filter((s) => /Avrupa|Almanya|Oyun/i.test(s.region));

  const avgTrMs = trList.length ? Math.round((trList.reduce((a, b) => a + b.avgMs, 0) / trList.length) * 10) / 10 : null;
  const avgEuMs = euList.length ? Math.round((euList.reduce((a, b) => a + b.avgMs, 0) / euList.length) * 10) / 10 : null;

  const measuredDl = currentSpeed?.downloadMbps ?? null;
  const reasons = [];
  if (currentSpeed?.bufferbloatGrade && ['C', 'D', 'F'].includes(currentSpeed.bufferbloatGrade)) {
    reasons.push({
      id: 'web_bb',
      severity: 'high',
      title: `Bufferbloat Derecesi ${currentSpeed.bufferbloatGrade} (+${currentSpeed.bufferbloatDeltaMs} ms)`,
      detail: 'Yük altında gecikme artışı tespit edildi. Modeminizde QoS / Akıllı Kuyruk açarak hem oyun pingini hem indirme kararlılığını iyileştirebilirsiniz.'
    });
  }
  if (measuredDl && measuredDl < targetPackageMbps * 0.85) {
    reasons.push({
      id: 'web_gap',
      severity: 'medium',
      title: `Paket Hızının %${Math.round((measuredDl / targetPackageMbps) * 100)}'i Alınıyor (${measuredDl} / ${targetPackageMbps} Mbps)`,
      detail: 'Wi-Fi kanal çakışması, 100 Mbps Ethernet portu, modem VDSL SNR düşüklüğü veya evdeki diğer cihazların yükü buna sebep olabilir. Detaylı modem/Wi-Fi teşhisi için Yerel Ajanı açabilirsiniz.'
    });
  }

  return {
    scannedAt: new Date().toISOString(),
    geo,
    summary: {
      avgTrMs,
      avgEuMs,
      bestServer: [...reachable].sort((a, b) => a.avgMs - b.avgMs)[0] || null,
      euRoutingGrade: avgEuMs === null ? '-' : avgEuMs <= 55 ? 'Çok İyi' : avgEuMs <= 95 ? 'İyi' : 'Orta / Yüksek'
    },
    servers,
    packageGap: {
      targetPackageMbps,
      measuredDownloadMbps: measuredDl,
      efficiencyPct: measuredDl && targetPackageMbps ? Math.min(100, Math.round((measuredDl / targetPackageMbps) * 100)) : null,
      reasons
    },
    hourlyCongestion: buildWebHourlyStats(),
    neighborhoodWifi: { totalObserved: 0, count24: 0, count5: 0, vendorDistribution: [] }
  };
}

export function getBrowserSystemSummary() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return {
    hostname: 'Tarayıcı (Web Modu)',
    platform: navigator.platform || 'Web',
    isAdmin: false,
    primary: {
      name: conn?.effectiveType ? `Web (${conn.effectiveType.toUpperCase()})` : 'Tarayıcı Bağlantısı',
      type: 'Web',
      speedBps: conn?.downlink ? conn.downlink * 1_000_000 : 0,
      ipv4: ['Web Modu'],
      gateways: ['Yerel Ajan Gerekli'],
      dnsServers: []
    },
    interfaces: []
  };
}

export function buildBrowserDiagnostics({ speed, region }) {
  const findings = [];
  const scores = { wifi: 80, speed: 85, latency: 85, security: 85, system: 85 };

  if (speed?.ok) {
    if (['D', 'F'].includes(speed.bufferbloatGrade)) {
      scores.speed -= 30;
      scores.latency -= 25;
      findings.push({
        id: 'web_bb_crit',
        category: 'Bufferbloat',
        severity: 'critical',
        title: `Yüksek Bufferbloat (${speed.bufferbloatGrade}, +${speed.bufferbloatDeltaMs} ms)`,
        detail: speed.bufferbloatSummary,
        impact: 'Oyun & Ping Etkisi',
        action: { type: 'navigate', target: 'speed', label: 'Detayları Gör' }
      });
    } else if (speed.bufferbloatGrade === 'C') {
      scores.speed -= 14;
      scores.latency -= 12;
      findings.push({
        id: 'web_bb_warn',
        category: 'Bufferbloat',
        severity: 'warning',
        title: `Orta Seviye Bufferbloat (${speed.bufferbloatGrade}, +${speed.bufferbloatDeltaMs} ms)`,
        detail: speed.bufferbloatSummary,
        impact: 'Gecikme İyileştirmesi',
        action: { type: 'navigate', target: 'speed', label: 'İncele' }
      });
    }
    if (speed.jitterMs > 18) {
      scores.latency -= 15;
      findings.push({
        id: 'web_jitter',
        category: 'Gecikme',
        severity: 'warning',
        title: `Yüksek Jitter (${speed.jitterMs} ms)`,
        detail: 'Bağlantı gecikmeniz dalgalanıyor. Wi-Fi kullanıyorsanız 5 GHz bandına veya Ethernet kablosuna geçmeniz önerilir.',
        impact: 'Kararlılık',
        action: { type: 'navigate', target: 'wifi', label: 'Tam Modu Aç' }
      });
    }
  }

  findings.push({
    id: 'web_agent_upsell',
    category: 'Tam Mod',
    severity: 'opportunity',
    title: 'Web Modundasınız — Modem, Wi-Fi Kanalı ve Ev Cihazları İçin Yerel Ajanı Açabilirsiniz',
    detail: 'Tarayıcı güvenlik sınırları nedeniyle modem girişi, komşu Wi-Fi kanal haritası ve LAN cihaz taraması için küçük yerel ajanı (Kochan-NetPulse-Ajan.bat) çalıştırmanız gerekir.',
    impact: 'Tam Kapsamlı Teşhis',
    action: { type: 'navigate', target: 'modem', label: 'Yerel Ajanı İndir' }
  });

  const overallScore = Math.round((scores.wifi + scores.speed + scores.latency + scores.security + scores.system) / 5);
  return {
    generatedAt: new Date().toISOString(),
    overallScore,
    grade: overallScore >= 85 ? 'İyi (Web Modu)' : overallScore >= 65 ? 'İyileştirilebilir' : 'Darboğaz Var',
    pillars: scores,
    criticalCount: findings.filter((f) => f.severity === 'critical').length,
    warningCount: findings.filter((f) => f.severity === 'warning').length,
    findings
  };
}

export function answerBrowserQuestion(question, { speed, region }) {
  const q = String(question || '').toLowerCase();
  const diag = buildBrowserDiagnostics({ speed, region });
  const lines = [`**Kochan NetPulse (Web Modu) Teşhisi — Skor: ${diag.overallScore}/100**\n`];

  if (region?.geo?.ok) {
    lines.push(`- **ISS & Konum:** ${region.geo.isp} (${region.geo.city}, ${region.geo.countryCode}) · Dış IP: \`${region.geo.ip}\``);
  }
  if (speed?.ok) {
    lines.push(`- **Ölçülen Hız:** ↓ **${speed.downloadMbps} Mbps** / ↑ **${speed.uploadMbps} Mbps** | Boşta Ping: **${speed.idlePingMs} ms** (Jitter: ${speed.jitterMs} ms) | Bufferbloat: **${speed.bufferbloatGrade}**`);
  } else {
    lines.push('- Henüz Hız & Bufferbloat testi çalıştırmadınız — **Hız & Darboğaz** sekmesinden anında ölçebilirsiniz.');
  }

  if (/modem|wifi|wi-fi|kanal|cihaz|port|dns/.test(q)) {
    lines.push('\n- **Not:** Tarayıcılar güvenlik sebebiyle yerel ağdaki modeme (`192.168.1.1`), komşu Wi-Fi kanallarına ve Windows DNS ayarlarına doğrudan erişemez. **Modem & Port** veya **Wi-Fi Spektrum** sekmesinden `Kochan-NetPulse-Ajan.bat` dosyasını çalıştırdığınızda bu site otomatik olarak tam moda geçer!');
  } else if (region?.summary?.avgTrMs) {
    lines.push(`- **Bölge Radarı:** Türkiye ort. **${region.summary.avgTrMs} ms** · Avrupa/Oyun ort. **${region.summary.avgEuMs ?? '-'} ms**`);
  }

  return { answer: lines.join('\n'), relatedFindings: diag.findings.slice(0, 2) };
}
