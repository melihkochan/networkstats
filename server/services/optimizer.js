import { runCmdUtf8, runElevatedPS, isValidIPv4 } from '../utils/exec.js';
import { addActionLog, readStore, writeStore } from '../utils/store.js';
import { getPrimaryInterface } from './systemInfo.js';

function sanitizeInterfaceName(name) {
  // Strip any shell metacharacters, allow letters, numbers, spaces, Turkish chars, hyphens, underscores, parens
  return String(name || '').replace(/["'`$;|&<>\\]/g, '').trim();
}

/**
 * 1-Click DNS Switch (backs up current DNS for 1-click rollback).
 */
export async function applyDns({ interfaceName, primaryDns, secondaryDns = '' }) {
  if (!isValidIPv4(primaryDns)) {
    return { ok: false, error: 'Geçersiz birincil DNS IP adresi.' };
  }
  if (secondaryDns && !isValidIPv4(secondaryDns)) {
    return { ok: false, error: 'Geçersiz ikincil DNS IP adresi.' };
  }

  const sys = await getPrimaryInterface();
  const iface = sanitizeInterfaceName(interfaceName || sys.primary?.name);
  if (!iface) return { ok: false, error: 'Aktif ağ adaptörü bulunamadı.' };

  // Save rollback backup if not already backed up
  const store = readStore();
  if (!store.dnsBackup?.[iface]) {
    writeStore((s) => ({
      ...s,
      dnsBackup: {
        ...(s.dnsBackup || {}),
        [iface]: { servers: sys.primary?.dnsServers || [], savedAt: new Date().toISOString() }
      }
    }));
  }

  const cmds = [
    `netsh interface ip set dns name="${iface}" static ${primaryDns}`
  ];
  if (secondaryDns) {
    cmds.push(`netsh interface ip add dns name="${iface}" ${secondaryDns} index=2`);
  }
  cmds.push('ipconfig /flushdns');

  const res = await runElevatedPS(cmds.join('\n'), 25000);
  addActionLog(
    `DNS Değişikliği (${iface} -> ${primaryDns}${secondaryDns ? ', ' + secondaryDns : ''})`,
    res.ok ? 'success' : 'error',
    res.ok ? 'DNS başarıyla uygulandı ve önbellek temizlendi' : res.stderr
  );

  return res.ok
    ? { ok: true, message: `${iface} için DNS ${primaryDns}${secondaryDns ? ' / ' + secondaryDns : ''} olarak güncellendi!` }
    : { ok: false, error: res.stderr || 'DNS değiştirilemedi', needsAdmin: res.needsAdmin };
}

/**
 * Restore DHCP (Automatic) DNS on the interface.
 */
export async function restoreDhcpDns(interfaceName) {
  const sys = await getPrimaryInterface();
  const iface = sanitizeInterfaceName(interfaceName || sys.primary?.name);
  if (!iface) return { ok: false, error: 'Aktif ağ adaptörü bulunamadı.' };

  const res = await runElevatedPS(
    `netsh interface ip set dns name="${iface}" dhcp\nipconfig /flushdns`,
    20000
  );
  addActionLog(`DNS Otomatiğe Dön (${iface})`, res.ok ? 'success' : 'error', res.stderr || 'DHCP DNS geri yüklendi');
  return res.ok
    ? { ok: true, message: `${iface} DNS ayarları otomatik (DHCP) moda döndürüldü.` }
    : { ok: false, error: res.stderr || 'İşlem başarısız', needsAdmin: res.needsAdmin };
}

/**
 * Flush Windows DNS cache (+ safe network refresh).
 */
export async function flushNetworkCaches() {
  const res = await runCmdUtf8('ipconfig /flushdns', 8000);
  addActionLog('DNS Önbellek Temizleme', res.ok ? 'success' : 'error', res.stdout.trim().slice(0, 120));
  return {
    ok: res.ok,
    message: res.ok ? 'Windows DNS çözümleyici önbelleği temizlendi.' : 'Önbellek temizlenemedi.',
    output: res.stdout.trim()
  };
}

/**
 * Automated binary-search Optimal MTU Discovery using `ping -n 1 -f -l <payload> 1.1.1.1`.
 * Finds exact largest unfragmented packet size (+28 bytes IP/ICMP header = Optimal MTU).
 */
export async function discoverOptimalMtu(target = '1.1.1.1') {
  const host = isValidIPv4(target) ? target : '1.1.1.1';
  const testPayload = async (bytes) => {
    const res = await runCmdUtf8(`ping -n 1 -w 1200 -f -l ${bytes} ${host}`, 3500);
    const out = `${res.stdout} ${res.stderr}`.toLowerCase();
    const fragmented = /fragment|parçalanmas|df\s*bit|100%\s*(loss|kayıp)/i.test(out);
    const replied = /ttl=/i.test(out);
    return replied && !fragmented;
  };

  // Check current MTU via netsh
  const mtuListRes = await runCmdUtf8('netsh interface ipv4 show subinterfaces', 6000);
  const sys = await getPrimaryInterface();
  const ifaceName = sys.primary?.name || '';
  let currentMtu = 1500;
  for (const line of (mtuListRes.stdout || '').split(/\r?\n/)) {
    if (ifaceName && line.toLowerCase().includes(ifaceName.toLowerCase())) {
      const m = line.trim().match(/^(\d+)/);
      if (m) currentMtu = parseInt(m[1], 10);
    }
  }

  // First check standard 1472 (MTU 1500) directly — fast path!
  const steps = [];
  const fits1472 = await testPayload(1472);
  steps.push({ payload: 1472, mtu: 1500, ok: fits1472 });

  let bestPayload = 1472;
  if (!fits1472) {
    // Check if host is reachable at all with small packet
    const fitsSmall = await testPayload(1200);
    steps.push({ payload: 1200, mtu: 1228, ok: fitsSmall });
    if (!fitsSmall) {
      return {
        ok: false,
        error: `${host} hedefine ICMP ping ulaşamadı (internet bağlantısı veya güvenlik duvarı engelliyor olabilir).`,
        currentMtu,
        steps
      };
    }

    let low = 1200;
    let high = 1471;
    bestPayload = 1200;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const ok = await testPayload(mid);
      steps.push({ payload: mid, mtu: mid + 28, ok });
      if (ok) {
        bestPayload = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
  }

  const optimalMtu = bestPayload + 28;
  return {
    ok: true,
    interfaceName: ifaceName,
    currentMtu,
    optimalPayload: bestPayload,
    optimalMtu,
    needsAdjustment: optimalMtu !== currentMtu,
    recommendation:
      optimalMtu === currentMtu
        ? `Mevcut MTU (${currentMtu}) hattınız için optimum değerde.`
        : `Hattınız ${optimalMtu} MTU destekliyor (PPPoE/Fiber/VPN üst başlığı kaynaklı). MTU değerini ${currentMtu} -> ${optimalMtu} yapmak paket parçalanmasını (fragmentation) ve ani lag dalgalanmalarını azaltır.`,
    steps
  };
}

export async function applyMtu({ interfaceName, mtu }) {
  const val = Number(mtu);
  if (!Number.isInteger(val) || val < 1280 || val > 1500) {
    return { ok: false, error: 'MTU değeri 1280 ile 1500 arasında olmalıdır.' };
  }
  const sys = await getPrimaryInterface();
  const iface = sanitizeInterfaceName(interfaceName || sys.primary?.name);
  if (!iface) return { ok: false, error: 'Aktif ağ adaptörü bulunamadı.' };

  const res = await runElevatedPS(
    `netsh interface ipv4 set subinterface "${iface}" mtu=${val} store=persistent`,
    20000
  );
  addActionLog(`MTU Güncelleme (${iface} -> ${val})`, res.ok ? 'success' : 'error', res.stderr || '');
  return res.ok
    ? { ok: true, message: `${iface} MTU değeri kalıcı olarak ${val} yapıldı!` }
    : { ok: false, error: res.stderr || 'MTU değiştirilemedi', needsAdmin: res.needsAdmin };
}

/**
 * Inspect Windows TCP Global Parameters (`netsh int tcp show global`).
 */
export async function getTcpStackAudit() {
  const res = await runCmdUtf8('netsh int tcp show global', 8000);
  const raw = res.stdout || '';
  const params = [];

  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key && val && !key.startsWith('-')) {
      params.push({ key, value: val });
    }
  }

  const autoTuning = params.find((p) => /auto-tuning|otomatik ayarlama/i.test(p.key))?.value || 'Bilinmiyor';
  const rsc = params.find((p) => /receive segment coalescing|alma kesimi/i.test(p.key))?.value || 'Bilinmiyor';
  const rss = params.find((p) => /receive-side scaling|alma tarafı/i.test(p.key))?.value || 'Bilinmiyor';
  const ecn = params.find((p) => /ecn/i.test(p.key))?.value || 'Bilinmiyor';

  const issues = [];
  if (/disabled|devre dışı/i.test(autoTuning)) {
    issues.push({
      id: 'autotuning',
      severity: 'high',
      title: 'TCP Receive Window Auto-Tuning Kapalı',
      detail: 'Windows TCP otomatik pencere ayarı kapalıysa yüksek hızlı (100+ Mbps) bağlantılarda indirme hızı yarıya düşebilir.'
    });
  }
  if (/disabled|devre dışı/i.test(rss)) {
    issues.push({
      id: 'rss',
      severity: 'medium',
      title: 'Receive-Side Scaling (RSS) Kapalı',
      detail: 'RSS açık olduğunda ağ paketleri birden fazla CPU çekirdeğine dağıtılır, yüksek hızlarda gecikme azalır.'
    });
  }

  return {
    auditedAt: new Date().toISOString(),
    summary: { autoTuning, rsc, rss, ecn },
    issues,
    params
  };
}

/**
 * 1-Click Safe TCP Performance Optimization (enables normal autotuning & RSS).
 */
export async function applySafeTcpOptimization() {
  const script = [
    'netsh int tcp set global autotuninglevel=normal',
    'netsh int tcp set global rss=enabled',
    'ipconfig /flushdns'
  ].join('\n');

  const res = await runElevatedPS(script, 20000);
  addActionLog('Windows TCP Yığını Optimizasyonu', res.ok ? 'success' : 'error', res.stderr || 'Auto-Tuning=Normal, RSS=Enabled');
  return res.ok
    ? { ok: true, message: 'TCP Receive Window Auto-Tuning (normal) ve RSS başarıyla optimize edildi!' }
    : { ok: false, error: res.stderr || 'TCP ayarı uygulanamadı', needsAdmin: res.needsAdmin };
}
