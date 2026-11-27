import { runPSJson } from '../utils/exec.js';
import { readStore } from '../utils/store.js';

const REGIONAL_SERVERS = [
  { id: 'cf_tr', name: 'Cloudflare İstanbul', host: '1.1.1.1', region: 'Türkiye', category: 'DNS / CDN', x: 66, y: 68 },
  { id: 'google_tr', name: 'Google Edge', host: '8.8.8.8', region: 'Türkiye / Yakın', category: 'DNS / Bulut', x: 63, y: 62 },
  { id: 'quad9', name: 'Quad9 Anycast', host: '9.9.9.9', region: 'İstanbul / Yakın', category: 'Güvenli DNS', x: 69, y: 64 },
  { id: 'riot_tr', name: 'Valorant / LoL TR (İstanbul)', host: '162.249.79.1', region: 'İstanbul', category: 'Oyun (TR)', x: 64, y: 71 },
  { id: 'riot_euw', name: 'Riot EUW (Frankfurt)', host: '162.249.72.1', region: 'Almanya', category: 'Oyun (EU)', x: 35, y: 36 },
  { id: 'valve_eu', name: 'Steam / CS2 (Viyana)', host: '146.66.155.1', region: 'Avusturya', category: 'Oyun (EU)', x: 46, y: 44 },
  { id: 'valve_fra', name: 'Steam / CS2 (Frankfurt)', host: '155.133.226.71', region: 'Almanya', category: 'Oyun (EU)', x: 33, y: 39 },
  { id: 'hetzner_de', name: 'Hetzner (Falkenstein)', host: 'fsn1-speed.hetzner.com', region: 'Almanya', category: 'Avrupa Omurga', x: 39, y: 34 },
  { id: 'ovh_eu', name: 'OVH (Fransa / Avrupa)', host: 'proof.ovh.net', region: 'Fransa', category: 'Avrupa Omurga', x: 22, y: 42 },
  { id: 'opendns', name: 'Cisco OpenDNS', host: '208.67.222.222', region: 'Global Anycast', category: 'DNS', x: 52, y: 50 }
];

async function fetchPublicIspGeo() {
  const headers = { 'User-Agent': 'NetPulse-KOCHAN/2.0' };
  // Try ipwho.is first (HTTPS, free, Turkish ISP + ASN + city/district)
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4500);
    const resp = await fetch('https://ipwho.is/', { signal: ctrl.signal, headers });
    clearTimeout(t);
    const data = await resp.json();
    if (data && data.success) {
      return {
        ok: true,
        ip: data.ip,
        isp: data.connection?.isp || data.connection?.org || 'Bilinmiyor',
        org: data.connection?.org || '',
        asn: data.connection?.asn ? `AS${data.connection.asn}` : '',
        domain: data.connection?.domain || '',
        city: data.city || '',
        region: data.region || '',
        country: data.country || 'Türkiye',
        countryCode: data.country_code || 'TR',
        latitude: data.latitude,
        longitude: data.longitude,
        timezone: data.timezone?.id || 'Europe/Istanbul'
      };
    }
  } catch {}

  // Fallback: ip-api.com
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4500);
    const resp = await fetch('http://ip-api.com/json/?fields=status,country,countryCode,regionName,city,lat,lon,isp,org,as,query', { signal: ctrl.signal, headers });
    clearTimeout(t);
    const d = await resp.json();
    if (d && d.status === 'success') {
      return {
        ok: true,
        ip: d.query,
        isp: d.isp || d.org || 'Bilinmiyor',
        org: d.org || '',
        asn: (d.as || '').split(' ')[0] || '',
        domain: '',
        city: d.city || '',
        region: d.regionName || '',
        country: d.country || 'Türkiye',
        countryCode: d.countryCode || 'TR',
        latitude: d.lat,
        longitude: d.lon,
        timezone: 'Europe/Istanbul'
      };
    }
  } catch {}

  return { ok: false, ip: null, isp: 'Erişilemedi', city: '', region: '', country: '' };
}

/**
 * Ping all 10 regional & gaming servers concurrently via .NET PingAsync inside one PowerShell call!
 */
async function probeRegionalServers() {
  const hostsLiteral = REGIONAL_SERVERS.map((s) => `'${s.host}'`).join(',');
  const script = `
$hosts = @(${hostsLiteral})
$results = @()
$allJobs = @()
foreach ($h in $hosts) {
  $p = New-Object System.Net.NetworkInformation.Ping
  $allJobs += [PSCustomObject]@{ host = $h; ping = $p }
}
# Run 3 parallel waves for accurate avg + jitter in ~1.5 seconds total!
$map = @{}
foreach ($h in $hosts) { $map[$h] = [PSCustomObject]@{ rtts = New-Object System.Collections.Generic.List[double]; lost = 0 } }
for ($wave = 0; $wave -lt 3; $wave++) {
  $tasks = @()
  foreach ($j in $allJobs) {
    try {
      $tasks += [PSCustomObject]@{ host = $j.host; task = $j.ping.SendPingAsync($j.host, 1400) }
    } catch { $map[$j.host].lost++ }
  }
  try { [System.Threading.Tasks.Task]::WaitAll(($tasks | ForEach-Object { $_.task }), 1700) | Out-Null } catch {}
  foreach ($t in $tasks) {
    if ($t.task.IsCompleted -and -not $t.task.IsFaulted -and $t.task.Result.Status -eq 'Success') {
      $map[$t.host].rtts.Add([double]$t.task.Result.RoundtripTime)
    } else {
      $map[$t.host].lost++
    }
  }
}
foreach ($j in $allJobs) { $j.ping.Dispose() }
foreach ($h in $hosts) {
  $entry = $map[$h]
  $results += [PSCustomObject]@{ host = $h; rtts = @($entry.rtts); lost = $entry.lost }
}
[PSCustomObject]@{ items = @($results) } | ConvertTo-Json -Depth 4 -Compress
`;

  const res = await runPSJson(script, 14000);
  const items = Array.isArray(res.data?.items) ? res.data.items : [];
  const byHost = new Map(items.map((x) => [x.host, x]));

  return REGIONAL_SERVERS.map((srv) => {
    const raw = byHost.get(srv.host);
    const rtts = Array.isArray(raw?.rtts) ? raw.rtts : raw?.rtts != null ? [raw.rtts] : [];
    const lost = raw?.lost ?? 3;
    if (!rtts.length) {
      return { ...srv, reachable: false, avgMs: null, minMs: null, jitterMs: null, lossPct: 100, quality: 'unreachable' };
    }
    const avgMs = Math.round((rtts.reduce((a, b) => a + b, 0) / rtts.length) * 10) / 10;
    const minMs = Math.min(...rtts);
    let jitter = 0;
    if (rtts.length >= 2) {
      for (let i = 1; i < rtts.length; i++) jitter += Math.abs(rtts[i] - rtts[i - 1]);
      jitter = Math.round((jitter / (rtts.length - 1)) * 10) / 10;
    }
    const lossPct = Math.round((lost / 3) * 100);
    const quality = avgMs <= 18 && lossPct === 0 ? 'excellent' : avgMs <= 45 && lossPct === 0 ? 'good' : avgMs <= 75 ? 'fair' : 'poor';
    return { ...srv, reachable: true, avgMs, minMs, jitterMs: jitter, lossPct, quality };
  });
}

/**
 * Analyze why user gets e.g. ~70 Mbps on a 100 Mbps package based on ALL real local signals.
 */
function buildPackageGapAnalysis(state, targetPackageMbps = 100) {
  const reasons = [];
  const linkMbps = state.system?.primary?.speedBps ? Math.round(state.system.primary.speedBps / 1_000_000) : null;
  const measuredDl = state.speed?.downloadMbps ?? null;
  const dslDown = state.modemData?.lineStats?.downRateMbps ?? null;
  const dslMax = state.modemData?.lineStats?.maxDownRateMbps ?? null;
  const snr = state.modemData?.lineStats?.snrDownDb ?? null;
  const deviceCount = state.lan?.totalCount ?? 0;

  if (linkMbps === 100) {
    reasons.push({
      id: 'fast_ethernet_100',
      severity: 'high',
      title: 'Ethernet Kartı / Modem Portu 100 Mbps (Fast Ethernet) Modunda',
      detail: 'Bilgisayarınız modeme 100 Mbps (1000 Mbps Gigabit değil) ile bağlı. TCP/IP + Ethernet çerçeve payı yüzünden 100 Mbps portun fiziksel tavanı ~92-94 Mbps\'tir; zayıf kablo, eski Cat5 veya yarı-dupleks/hatalarda hız kolayca 65-75 Mbps\'e geriler. Cat5e/Cat6 kablo ve Gigabit port kontrolü önerilir.'
    });
  }

  if (dslDown !== null && dslDown < targetPackageMbps * 0.9) {
    reasons.push({
      id: 'vdsl_sync_cap',
      severity: 'high',
      title: `Modem VDSL Senkron Hızı ${dslDown} Mbps (Paket: ${targetPackageMbps} Mbps)`,
      detail: `Modeminiz santralle ${dslDown} Mbps üzerinden anlaşmış${dslMax ? ` (Hat maks kapasitesi: ${dslMax} Mbps)` : ''}${snr !== null ? `, SNR Margin: ${snr} dB` : ''}. Bina içi kablo/ek/splitter kaybı veya santral mesafesi hızı burada sınırlıyor.`
    });
  }

  if (state.speed?.bufferbloatGrade && ['C', 'D', 'F'].includes(state.speed.bufferbloatGrade)) {
    reasons.push({
      id: 'bufferbloat_throttle',
      severity: 'medium',
      title: `Bufferbloat Derecesi ${state.speed.bufferbloatGrade} (+${state.speed.bufferbloatDeltaMs} ms Gecikme Şişmesi)`,
      detail: 'Modem kuyruğu dolduğunda TCP paket gecikmesi artar, bu da hem indirme verimini düşürür hem oyunlarda ani ping sıçramasına neden olur.'
    });
  }

  if (deviceCount >= 6) {
    reasons.push({
      id: 'shared_lan_load',
      severity: 'medium',
      title: `Ağda Eşzamanlı ${deviceCount} Aktif Cihaz Bağlı`,
      detail: 'Test sırasında evdeki telefon, TV veya diğer cihazların (4K yayın, güncelleme, yedekleme) kullandığı 15–25 Mbps bant genişliği doğrudan sizin hızınızdan düşer.'
    });
  }

  // Check Hop 2 CGNAT (100.64.0.0/10)
  const hop2 = state.bottleneck?.hops?.find((h) => h.hop === 2);
  const cgnatHop = hop2?.ip && /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(hop2.ip);
  if (cgnatHop) {
    reasons.push({
      id: 'isp_cgnat_pool',
      severity: 'info',
      title: `ISS CGNAT Havuzu Algılandı (Santral Hop 2: ${hop2.ip})`,
      detail: 'İnternet sağlayıcınız trafiğinizi paylaşımlı CGNAT geçidinden geçiriyor. Akşam saatlerinde (20:00–23:30) mahalle/havuz yoğunluğu arttığında hız %15-30 düşebilir.'
    });
  }

  if (state.mtu?.ok && state.mtu.needsAdjustment) {
    reasons.push({
      id: 'mtu_frag',
      severity: 'medium',
      title: `MTU Parçalanması (${state.mtu.currentMtu} → Optimal ${state.mtu.optimalMtu})`,
      detail: 'PPPoE VDSL/Fiber hatlarda MTU 1500 yerine 1492 olmadığında paketler bölünür ve TCP verimi düşer.'
    });
  }

  const gapPct = measuredDl && targetPackageMbps > 0 ? Math.max(0, Math.round((1 - measuredDl / targetPackageMbps) * 100)) : null;

  return {
    targetPackageMbps,
    measuredDownloadMbps: measuredDl,
    efficiencyPct: measuredDl && targetPackageMbps ? Math.min(100, Math.round((measuredDl / targetPackageMbps) * 100)) : null,
    gapPct,
    cgnatDetectedFromTrace: Boolean(cgnatHop),
    cgnatHopIp: cgnatHop ? hop2.ip : null,
    reasons
  };
}

/**
 * Aggregate historical speedtests by hour of day (00..23) to expose neighborhood evening peak congestion.
 */
function buildHourlyCongestionStats() {
  const store = readStore();
  const hist = store.speedHistory || [];
  const buckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    samples: 0,
    avgDownload: null,
    avgPing: null,
    _dlSum: 0,
    _pingSum: 0
  }));

  for (const h of hist) {
    if (!h.time || !h.downloadMbps) continue;
    const hr = new Date(h.time).getHours();
    const b = buckets[hr];
    b.samples++;
    b._dlSum += h.downloadMbps;
    b._pingSum += h.idlePingMs || 0;
  }

  return buckets
    .filter((b) => b.samples > 0)
    .map((b) => ({
      hour: b.hour,
      label: b.label,
      samples: b.samples,
      avgDownload: Math.round((b._dlSum / b.samples) * 10) / 10,
      avgPing: Math.round((b._pingSum / b.samples) * 10) / 10
    }));
}

/**
 * Compute surrounding Wi-Fi neighborhood breakdown (Router brands, 2.4 vs 5 GHz ratio, channel spread).
 */
function buildNeighborhoodWifiStats(wifi) {
  const nets = wifi?.networks || [];
  const vendorCounts = {};
  let count24 = 0;
  let count5 = 0;

  for (const ap of nets) {
    if (ap.band === '5 GHz') count5++;
    else count24++;
    const v = ap.vendor || 'Bilinmiyor';
    vendorCounts[v] = (vendorCounts[v] || 0) + 1;
  }

  const vendorDistribution = Object.entries(vendorCounts)
    .map(([vendor, count]) => ({ vendor, count, pct: nets.length ? Math.round((count / nets.length) * 100) : 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    totalObserved: nets.length,
    count24,
    count5,
    vendorDistribution
  };
}

/**
 * Single fast dual-ping tick (Modem Gateway + 1.1.1.1) for real-time Lag Spike Monitor over WebSocket!
 */
export async function sampleLivePing(gatewayIp = '192.168.1.1') {
  const gw = gatewayIp || '192.168.1.1';
  const script = `
$p1 = New-Object System.Net.NetworkInformation.Ping
$p2 = New-Object System.Net.NetworkInformation.Ping
$t1 = $p1.SendPingAsync('${gw}', 900)
$t2 = $p2.SendPingAsync('1.1.1.1', 1200)
try { [System.Threading.Tasks.Task]::WaitAll(@($t1, $t2), 1300) | Out-Null } catch {}
$m = $null; $i = $null
if ($t1.IsCompleted -and -not $t1.IsFaulted -and $t1.Result.Status -eq 'Success') { $m = $t1.Result.RoundtripTime }
if ($t2.IsCompleted -and -not $t2.IsFaulted -and $t2.Result.Status -eq 'Success') { $i = $t2.Result.RoundtripTime }
$p1.Dispose(); $p2.Dispose()
[PSCustomObject]@{ modemMs = $m; internetMs = $i; ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } | ConvertTo-Json -Compress
`;
  const res = await runPSJson(script, 3000);
  if (!res.ok || !res.data) return null;
  return {
    ts: res.data.ts,
    timeLabel: new Date(res.data.ts).toLocaleTimeString('tr-TR', { hour12: false }),
    modemMs: res.data.modemMs,
    internetMs: res.data.internetMs,
    spike: (res.data.internetMs !== null && res.data.internetMs >= 45) || (res.data.modemMs !== null && res.data.modemMs >= 10),
    dropped: res.data.internetMs === null
  };
}

export async function runRegionIntelligence(state, targetPackageMbps = 100) {
  const [geo, servers] = await Promise.all([
    fetchPublicIspGeo(),
    probeRegionalServers()
  ]);

  const reachableServers = servers.filter((s) => s.reachable);
  const trServers = reachableServers.filter((s) => /Türkiye|İstanbul/i.test(s.region));
  const euServers = reachableServers.filter((s) => /Almanya|Avusturya|Fransa/i.test(s.region));

  const avgTrMs = trServers.length ? Math.round((trServers.reduce((s, x) => s + x.avgMs, 0) / trServers.length) * 10) / 10 : null;
  const avgEuMs = euServers.length ? Math.round((euServers.reduce((s, x) => s + x.avgMs, 0) / euServers.length) * 10) / 10 : null;

  return {
    scannedAt: new Date().toISOString(),
    geo,
    summary: {
      avgTrMs,
      avgEuMs,
      bestServer: [...reachableServers].sort((a, b) => a.avgMs - b.avgMs)[0] || null,
      euRoutingGrade: avgEuMs === null ? '-' : avgEuMs <= 42 ? 'Mükemmel (Doğrudan Peering)' : avgEuMs <= 58 ? 'İyi' : avgEuMs <= 78 ? 'Orta' : 'Yüksek Gecikme'
    },
    servers,
    packageGap: buildPackageGapAnalysis(state, targetPackageMbps),
    hourlyCongestion: buildHourlyCongestionStats(),
    neighborhoodWifi: buildNeighborhoodWifiStats(state.wifi)
  };
}
