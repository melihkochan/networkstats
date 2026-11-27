import { runCmdUtf8, runPSJson } from '../utils/exec.js';
import { getPrimaryInterface } from './systemInfo.js';

/**
 * Rapid ICMP ping statistics to a target host using .NET Ping (locale-independent, zero parsing bugs!).
 */
async function pingTargetStats(host, count = 10) {
  if (!host) return { host: '', reachable: false, lossPct: 100, avgMs: null, minMs: null, maxMs: null, jitterMs: null, samples: [] };

  const script = `
$p = New-Object System.Net.NetworkInformation.Ping
$rtts = @()
$lost = 0
for ($i = 0; $i -lt ${count}; $i++) {
  try {
    $r = $p.Send('${host}', 1200)
    if ($r.Status -eq 'Success') { $rtts += $r.RoundtripTime } else { $lost++ }
  } catch { $lost++ }
  Start-Sleep -Milliseconds 120
}
$p.Dispose()
[PSCustomObject]@{ rtts = $rtts; lost = $lost; total = ${count} } | ConvertTo-Json -Compress
`;
  const res = await runPSJson(script, 20000);
  if (!res.ok || !res.data) {
    return { host, reachable: false, lossPct: 100, avgMs: null, minMs: null, maxMs: null, jitterMs: null, samples: [] };
  }

  const samples = Array.isArray(res.data.rtts) ? res.data.rtts : res.data.rtts !== undefined && res.data.rtts !== null ? [res.data.rtts] : [];
  const lossPct = Math.round(((res.data.lost || 0) / count) * 100);
  if (!samples.length) {
    return { host, reachable: false, lossPct, avgMs: null, minMs: null, maxMs: null, jitterMs: null, samples: [] };
  }

  const avgMs = Math.round((samples.reduce((a, b) => a + b, 0) / samples.length) * 10) / 10;
  const minMs = Math.min(...samples);
  const maxMs = Math.max(...samples);
  let jitter = 0;
  if (samples.length >= 2) {
    for (let i = 1; i < samples.length; i++) jitter += Math.abs(samples[i] - samples[i - 1]);
    jitter = Math.round((jitter / (samples.length - 1)) * 10) / 10;
  }

  return { host, reachable: true, lossPct, avgMs, minMs, maxMs, jitterMs: jitter, samples };
}

/**
 * Parse `tracert -d -h 12 -w 700 1.1.1.1` across both TR and EN Windows.
 */
async function runQuickTraceroute(target = '1.1.1.1') {
  const res = await runCmdUtf8(`tracert -d -h 12 -w 700 ${target}`, 22000);
  const hops = [];

  for (const rawLine of (res.stdout || '').split(/\r?\n/)) {
    const m = rawLine.match(/^\s*(\d{1,2})\s+(.+)$/);
    if (!m) continue;
    const hopNum = parseInt(m[1], 10);
    const rest = m[2].trim();

    const ipMatch = rest.match(/(\d{1,3}(?:\.\d{1,3}){3})\s*$/);
    const ip = ipMatch ? ipMatch[1] : '*';

    const rttMatches = [...rest.matchAll(/(?:<\s*1|(\d+))\s*ms/gi)];
    const rtts = rttMatches.map((x) => (x[1] ? parseInt(x[1], 10) : 1));
    const avgMs = rtts.length ? Math.round((rtts.reduce((a, b) => a + b, 0) / rtts.length) * 10) / 10 : null;

    let stage = 'İnternet Omurgası';
    if (hopNum === 1) stage = 'Modem / Yerel Ağ Geçidi';
    else if (hopNum === 2) stage = 'ISS İlk Santral / BNG';
    else if (hopNum <= 4) stage = 'ISS Ulusal Omurga';
    else if (ip === target) stage = 'Hedef Sunucu (Cloudflare)';

    hops.push({
      hop: hopNum,
      ip,
      rtts,
      avgMs,
      timedOut: ip === '*' && rtts.length === 0,
      stage
    });
  }

  return hops;
}

/**
 * Pinpoints exact bottleneck stage: PC/Wi-Fi -> Modem -> ISP First Hop -> Global Internet.
 */
export async function runBottleneckAnalysis() {
  const sys = await getPrimaryInterface();
  const gatewayIp = sys.primary?.gateways?.[0] || '';
  const connType = /wireless|wi-fi|wlan/i.test(`${sys.primary?.type} ${sys.primary?.name}`) ? 'Wi-Fi' : 'Kablolu (Ethernet)';

  const [gatewayStats, cfStats, googleStats, hops] = await Promise.all([
    pingTargetStats(gatewayIp, 10),
    pingTargetStats('1.1.1.1', 10),
    pingTargetStats('8.8.8.8', 8),
    runQuickTraceroute('1.1.1.1')
  ]);

  const ispHop = hops.find((h) => h.hop === 2 && !h.timedOut) || hops.find((h) => h.hop === 3 && !h.timedOut) || null;

  // Determine exact bottleneck
  let verdict = 'healthy';
  let culprit = 'Darboğaz Tespit Edilmedi';
  let explanation = 'Bilgisayarınızdan modeme ve internete olan bağlantı gecikmesi ve kararlılığı gayet iyi görünüyor.';
  let actions = [];

  if (!gatewayStats.reachable) {
    verdict = 'critical';
    culprit = 'Modem / Yerel Bağlantı Sorunu';
    explanation = `Modeminiz (${gatewayIp || 'Ağ Geçidi'}) ping yanıtı vermiyor. Wi-Fi bağlantınız kopmuş veya modem ICMP yanıtlarını engelliyor olabilir.`;
    actions = ['Wi-Fi / Ethernet bağlantısını kontrol edin', 'Modemi yeniden başlatın'];
  } else if (gatewayStats.lossPct >= 5 || gatewayStats.avgMs > 12 || gatewayStats.jitterMs > 8) {
    verdict = 'critical';
    culprit = `Yerel Ağ / ${connType} Darboğazı (PC ↔ Modem)`;
    explanation = `Sadece modeminize ulaşırken bile ortalama ${gatewayStats.avgMs} ms gecikme, ${gatewayStats.jitterMs} ms jitter ve %${gatewayStats.lossPct} paket kaybı yaşanıyor! İnternet yavaşlığının ana kaynağı ISS değil, ev içi ${connType} bağlantınız.`;
    actions = [
      'Wi-Fi Spektrum sekmesinden daha boş bir kanala veya 5 GHz bandına geçin',
      'Modem ile aranızdaki duvar/mesafeyi azaltın veya kritik cihazlarda Ethernet kullanın'
    ];
  } else if (!cfStats.reachable && !googleStats.reachable) {
    verdict = 'critical';
    culprit = 'İnternet Çıkışı Yok (Modem ↔ ISS)';
    explanation = `Modeminize sorunsuz (${gatewayStats.avgMs} ms) ulaşılıyor ancak dış internete çıkış yok. Sorun modem WAN bağlantısında veya internet servis sağlayıcınızda.`;
    actions = ['Modem DSL/Fiber/İnternet ışığını kontrol edin', 'Modem Kontrol sekmesinden hat değerlerini inceleyin'];
  } else if (cfStats.lossPct >= 5) {
    verdict = 'critical';
    culprit = 'ISS Hat / Paket Kaybı Darboğazı';
    explanation = `Modeminiz temiz (${gatewayStats.avgMs} ms, %0 kayıp) fakat internete çıkarken %${cfStats.lossPct} paket kaybı oluyor. Bu durum genelde düşük DSL SNR margin, arızalı kablo/splitter veya ISS santral yoğunluğundan kaynaklanır.`;
    actions = ['Modem arayüzünden SNR Margin ve CRC hatalarını kontrol edin', 'ISS teknik destek kaydı açın'];
  } else if (ispHop && ispHop.avgMs && ispHop.avgMs - gatewayStats.avgMs > 35) {
    verdict = 'warning';
    culprit = 'ISS İlk Atlama / Santral Gecikmesi';
    explanation = `Modeminiz çok hızlı (${gatewayStats.avgMs} ms) ancak ISS ilk santralinde (${ispHop.ip}) gecikme ${ispHop.avgMs} ms'e sıçrıyor. Hat profili (Interleaved / Fastpath) veya bölgesel ISS yoğunluğu etkili olabilir.`;
    actions = ['ISS üzerinden Fastpath / düşük gecikme profili sorgulayın', 'Bufferbloat testi yaparak yük altında şişme olup olmadığını kontrol edin'];
  } else if (cfStats.avgMs > 55 || cfStats.jitterMs > 12) {
    verdict = 'warning';
    culprit = 'Yüksek Dış Gecikme / Jitter';
    explanation = `Yerel ağ temiz (${gatewayStats.avgMs} ms) ancak internet ortalama ${cfStats.avgMs} ms (jitter ${cfStats.jitterMs} ms). Arka planda bant genişliği tüketen bir cihaz/uygulama veya ISS yönlendirmesi kaynaklı olabilir.`;
    actions = ['Uygulamalar ve Cihazlar sekmesinden yoğun trafik yapanları kontrol edin', 'Hız & Bufferbloat testini çalıştırın'];
  }

  return {
    analyzedAt: new Date().toISOString(),
    connectionType: connType,
    stages: [
      {
        id: 'local_to_modem',
        label: `PC → Modem (${connType})`,
        target: gatewayIp || 'Modem',
        avgMs: gatewayStats.avgMs,
        jitterMs: gatewayStats.jitterMs,
        lossPct: gatewayStats.lossPct,
        status: !gatewayStats.reachable || gatewayStats.lossPct >= 5 || gatewayStats.avgMs > 12 ? 'bad' : gatewayStats.avgMs > 5 ? 'warn' : 'good'
      },
      {
        id: 'modem_to_isp',
        label: 'Modem → ISS Santral',
        target: ispHop?.ip || 'Gizli/ICMP Kapalı',
        avgMs: ispHop?.avgMs ?? null,
        jitterMs: null,
        lossPct: ispHop?.timedOut ? 100 : 0,
        status: !ispHop ? 'neutral' : ispHop.avgMs > 40 ? 'bad' : ispHop.avgMs > 22 ? 'warn' : 'good'
      },
      {
        id: 'isp_to_cloudflare',
        label: 'İnternet (Cloudflare 1.1.1.1)',
        target: '1.1.1.1',
        avgMs: cfStats.avgMs,
        jitterMs: cfStats.jitterMs,
        lossPct: cfStats.lossPct,
        status: !cfStats.reachable || cfStats.lossPct >= 5 || cfStats.avgMs > 70 ? 'bad' : cfStats.avgMs > 38 ? 'warn' : 'good'
      },
      {
        id: 'isp_to_google',
        label: 'İnternet (Google 8.8.8.8)',
        target: '8.8.8.8',
        avgMs: googleStats.avgMs,
        jitterMs: googleStats.jitterMs,
        lossPct: googleStats.lossPct,
        status: !googleStats.reachable || googleStats.lossPct >= 5 || googleStats.avgMs > 70 ? 'bad' : googleStats.avgMs > 40 ? 'warn' : 'good'
      }
    ],
    verdict,
    culprit,
    explanation,
    actions,
    gatewayStats,
    cfStats,
    googleStats,
    hops
  };
}
