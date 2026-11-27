import dns from 'dns/promises';
import net from 'net';
import { runCmdUtf8, runPSJson } from '../utils/exec.js';
import { lookupVendor, normalizeMac } from '../utils/oui.js';
import { readStore, writeStore } from '../utils/store.js';
import { getPrimaryInterface } from './systemInfo.js';

function getSubnetBase(ip) {
  if (!ip) return null;
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  return `${parts[0]}.${parts[1]}.${parts[2]}`;
}

/**
 * Fast parallel ICMP ping sweep of /24 subnet using .NET PingAsync inside a single PowerShell call!
 * Populates the OS ARP table AND returns exact RTT latency for every live host in ~2 seconds.
 */
async function fastSubnetPingSweep(basePrefix) {
  const script = `
$tasks = New-Object System.Collections.Generic.List[object]
$ips = 1..254 | ForEach-Object { "${basePrefix}.$_" }
foreach ($ip in $ips) {
  $p = New-Object System.Net.NetworkInformation.Ping
  $tasks.Add([PSCustomObject]@{ ip = $ip; ping = $p; task = $p.SendPingAsync($ip, 380) })
}
try { [System.Threading.Tasks.Task]::WaitAll(($tasks | ForEach-Object { $_.task }), 2200) | Out-Null } catch {}
$results = @()
foreach ($item in $tasks) {
  if ($item.task.IsCompleted -and -not $item.task.IsFaulted -and $item.task.Result.Status -eq 'Success') {
    $results += [PSCustomObject]@{ ip = $item.ip; rtt = $item.task.Result.RoundtripTime }
  }
  $item.ping.Dispose()
}
[PSCustomObject]@{ items = @($results) } | ConvertTo-Json -Depth 3 -Compress
`;
  const res = await runPSJson(script, 10000);
  const map = new Map();
  const list = Array.isArray(res.data?.items) ? res.data.items : res.data?.items ? [res.data.items] : [];
  if (res.ok) {
    for (const item of list) {
      if (item?.ip) map.set(item.ip, item.rtt);
    }
  }
  return map;
}

/**
 * Parse `arp -a` across both TR and EN Windows.
 */
async function readArpTable(subnetPrefix) {
  const res = await runCmdUtf8('arp -a', 6000);
  const entries = new Map();
  if (!res.stdout) return entries;

  for (const line of res.stdout.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-fA-F]{2}(?:-[0-9a-fA-F]{2}){5})\s+(\S+)/);
    if (!m) continue;
    const ip = m[1];
    const mac = normalizeMac(m[2]);
    const type = m[3].toLowerCase();

    // Skip broadcast / multicast / invalid MACs
    if (mac === 'FF:FF:FF:FF:FF:FF' || mac.startsWith('01:00:5E') || mac.startsWith('33:33:')) continue;
    if (ip.endsWith('.255') || ip.startsWith('224.') || ip.startsWith('239.')) continue;
    if (subnetPrefix && !ip.startsWith(`${subnetPrefix}.`)) continue;

    entries.set(ip, { ip, mac, arpType: type });
  }
  return entries;
}

async function resolveHostnameSafe(ip) {
  try {
    const names = await Promise.race([
      dns.reverse(ip),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 650))
    ]);
    return Array.isArray(names) && names[0] ? names[0] : '';
  } catch {
    return '';
  }
}

export async function probeHostPorts(ip, ports = [80, 443, 22, 445, 554, 3389, 8080]) {
  const check = (port) =>
    new Promise((resolve) => {
      const sock = new net.Socket();
      let done = false;
      const finish = (open) => {
        if (done) return;
        done = true;
        sock.destroy();
        resolve(open ? port : null);
      };
      sock.setTimeout(320);
      sock.once('connect', () => finish(true));
      sock.once('timeout', () => finish(false));
      sock.once('error', () => finish(false));
      sock.connect(port, ip);
    });

  const results = await Promise.all(ports.map(check));
  return results.filter(Boolean);
}

/**
 * Full LAN device discovery:
 * - Parallel subnet ping sweep
 * - ARP table harvest
 * - Reverse DNS hostname + OUI manufacturer + device category
 * - Marks Gateway, Local PC, Trusted devices, and New/Unknown devices
 */
export async function scanLanDevices({ activeSweep = true } = {}) {
  const sys = await getPrimaryInterface();
  const primary = sys.primary;
  const localIp = primary?.ipv4?.[0] || '';
  const localMac = normalizeMac(primary?.mac || '');
  const gatewayIp = primary?.gateways?.[0] || '';
  const prefix = getSubnetBase(localIp || gatewayIp);

  let pingMap = new Map();
  if (activeSweep && prefix) {
    pingMap = await fastSubnetPingSweep(prefix);
  }

  const arpMap = await readArpTable(prefix);
  const store = readStore();
  const known = { ...(store.knownDevices || {}) };
  const nowIso = new Date().toISOString();

  // Merge all discovered IPs (ping responses + ARP + local PC + gateway)
  const ipSet = new Set([...arpMap.keys(), ...pingMap.keys()]);
  if (localIp) ipSet.add(localIp);
  if (gatewayIp) ipSet.add(gatewayIp);

  const rawDevices = [];
  for (const ip of ipSet) {
    const arp = arpMap.get(ip);
    const isSelf = ip === localIp;
    const isGateway = ip === gatewayIp;
    const mac = isSelf ? localMac : arp?.mac || '';

    // Ignore stale ARP entries that didn't respond to ping unless they are self or gateway
    const rtt = pingMap.has(ip) ? pingMap.get(ip) : null;
    if (!isSelf && !isGateway && rtt === null && !arp) continue;

    rawDevices.push({ ip, mac, isSelf, isGateway, rtt, online: isSelf || rtt !== null || Boolean(arp) });
  }

  // Resolve hostnames concurrently
  const devices = await Promise.all(
    rawDevices.map(async (d) => {
      const hostname = d.isSelf ? sys.hostname : await resolveHostnameSafe(d.ip);
      const vendorInfo = lookupVendor(d.mac);
      const macKey = d.mac || `ip:${d.ip}`;
      const existing = known[macKey];
      const isNew = !existing && !d.isSelf && !d.isGateway;

      // Update known devices registry
      known[macKey] = {
        label: existing?.label || '',
        trusted: existing?.trusted ?? (d.isSelf || d.isGateway),
        firstSeen: existing?.firstSeen || nowIso,
        lastSeen: nowIso,
        lastIp: d.ip,
        vendor: vendorInfo.vendor
      };

      let deviceType = vendorInfo.type;
      if (d.isGateway) deviceType = 'router';
      else if (d.isSelf) deviceType = 'pc';

      return {
        ip: d.ip,
        mac: d.mac || 'Bilinmiyor',
        hostname,
        label: existing?.label || '',
        vendor: vendorInfo.vendor,
        randomizedMac: vendorInfo.randomized,
        deviceType,
        rttMs: d.isSelf ? 0 : d.rtt,
        online: d.online,
        respondedToPing: d.isSelf || d.rtt !== null,
        isSelf: d.isSelf,
        isGateway: d.isGateway,
        trusted: known[macKey].trusted,
        isNew,
        firstSeen: known[macKey].firstSeen,
        lastSeen: nowIso
      };
    })
  );

  // Persist known devices history
  writeStore({ knownDevices: known });

  // Sort: Gateway first, then Self, then online by IP numeric order
  const ipNum = (ip) => ip.split('.').reduce((acc, o) => acc * 256 + Number(o), 0);
  devices.sort((a, b) => {
    if (a.isGateway !== b.isGateway) return a.isGateway ? -1 : 1;
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    if (a.respondedToPing !== b.respondedToPing) return a.respondedToPing ? -1 : 1;
    return ipNum(a.ip) - ipNum(b.ip);
  });

  return {
    scannedAt: nowIso,
    subnet: prefix ? `${prefix}.0/24` : 'Bilinmiyor',
    localIp,
    gatewayIp,
    totalCount: devices.length,
    newDeviceCount: devices.filter((d) => d.isNew).length,
    untrustedCount: devices.filter((d) => !d.trusted && !d.isSelf && !d.isGateway).length,
    devices
  };
}

export function updateDeviceMeta(mac, { label, trusted }) {
  const key = normalizeMac(mac) || mac;
  const updated = writeStore((s) => {
    const known = { ...(s.knownDevices || {}) };
    const cur = known[key] || { firstSeen: new Date().toISOString() };
    known[key] = {
      ...cur,
      ...(label !== undefined ? { label: String(label).slice(0, 60) } : {}),
      ...(trusted !== undefined ? { trusted: Boolean(trusted) } : {}),
      lastSeen: new Date().toISOString()
    };
    return { ...s, knownDevices: known };
  });
  return updated.knownDevices[key];
}
