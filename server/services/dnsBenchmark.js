import dns from 'dns/promises';
import { getPrimaryInterface } from './systemInfo.js';

export const DNS_PROVIDERS = [
  { id: 'cloudflare', name: 'Cloudflare', primary: '1.1.1.1', secondary: '1.0.0.1', tag: 'En Hızlı & Gizlilik', feature: 'Hız odaklı' },
  { id: 'cloudflare_sec', name: 'Cloudflare Güvenli', primary: '1.1.1.2', secondary: '1.0.0.2', tag: 'Zararlı Yazılım Engelleyici', feature: 'Malware koruması' },
  { id: 'google', name: 'Google Public DNS', primary: '8.8.8.8', secondary: '8.8.4.4', tag: 'Yüksek Kararlılık', feature: 'Global ağ' },
  { id: 'quad9', name: 'Quad9', primary: '9.9.9.9', secondary: '149.112.112.112', tag: 'Güvenlik Odaklı', feature: 'Tehdit engelleme' },
  { id: 'adguard', name: 'AdGuard DNS', primary: '94.140.14.14', secondary: '94.140.15.15', tag: 'Reklam & İzleyici Engelleme', feature: 'Reklam engelleme' },
  { id: 'opendns', name: 'Cisco OpenDNS', primary: '208.67.222.222', secondary: '208.67.220.220', tag: 'Kurumsal Güvenilirlik', feature: 'Phishing koruması' },
  { id: 'controld', name: 'Control D', primary: '76.76.2.0', secondary: '76.76.10.0', tag: 'Düşük Gecikme', feature: 'Modern anycast' }
];

const TEST_DOMAINS = [
  'google.com',
  'youtube.com',
  'cloudflare.com',
  'github.com',
  'wikipedia.org',
  'netflix.com'
];

async function queryOnce(resolver, domain, timeoutMs = 1800) {
  const start = performance.now();
  try {
    await Promise.race([
      resolver.resolve4(domain),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs))
    ]);
    return { ok: true, ms: performance.now() - start };
  } catch {
    return { ok: false, ms: timeoutMs };
  }
}

async function benchmarkSingleProvider(provider) {
  const resolver = new dns.Resolver();
  try {
    resolver.setServers([provider.primary]);
  } catch {
    return { ...provider, reachable: false, avgMs: null, minMs: null, maxMs: null, reliability: 0 };
  }

  const samples = [];
  let success = 0;

  for (const domain of TEST_DOMAINS) {
    const r = await queryOnce(resolver, domain);
    if (r.ok) {
      success++;
      samples.push(r.ms);
    }
  }

  if (!samples.length) {
    return { ...provider, reachable: false, avgMs: null, minMs: null, maxMs: null, reliability: 0 };
  }

  const avgMs = Math.round((samples.reduce((a, b) => a + b, 0) / samples.length) * 10) / 10;
  const minMs = Math.round(Math.min(...samples) * 10) / 10;
  const maxMs = Math.round(Math.max(...samples) * 10) / 10;
  const reliability = Math.round((success / TEST_DOMAINS.length) * 100);

  return {
    ...provider,
    reachable: true,
    avgMs,
    minMs,
    maxMs,
    reliability
  };
}

/**
 * Benchmarks current system DNS against all major public DNS resolvers concurrently.
 */
export async function runDnsBenchmark() {
  const sys = await getPrimaryInterface();
  const currentDnsList = sys.primary?.dnsServers || [];
  const currentPrimary = currentDnsList[0] || '';

  const list = [...DNS_PROVIDERS];
  if (currentPrimary && !list.some((p) => p.primary === currentPrimary)) {
    list.unshift({
      id: 'current',
      name: 'Mevcut Sistem / ISS DNS',
      primary: currentPrimary,
      secondary: currentDnsList[1] || '',
      tag: 'Şu An Aktif',
      feature: 'Mevcut ayar',
      isCurrent: true
    });
  } else {
    for (const p of list) {
      if (p.primary === currentPrimary) p.isCurrent = true;
    }
  }

  const results = await Promise.all(list.map(benchmarkSingleProvider));
  results.sort((a, b) => {
    if (a.reachable !== b.reachable) return a.reachable ? -1 : 1;
    return (a.avgMs ?? 9999) - (b.avgMs ?? 9999);
  });

  const fastest = results.find((r) => r.reachable) || null;
  const currentResult = results.find((r) => r.isCurrent) || null;
  const improvementMs =
    fastest && currentResult && currentResult.avgMs && fastest.avgMs
      ? Math.max(0, Math.round((currentResult.avgMs - fastest.avgMs) * 10) / 10)
      : 0;

  return {
    testedAt: new Date().toISOString(),
    interfaceName: sys.primary?.name || '',
    currentDnsServers: currentDnsList,
    fastest,
    currentResult,
    improvementMs,
    results
  };
}
