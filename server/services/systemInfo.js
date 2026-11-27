import os from 'os';
import { runPSJson, isAdmin } from '../utils/exec.js';

let prevTrafficSample = null;

/**
 * Fetches active Windows network interfaces using .NET System.Net.NetworkInformation.
 * Zero CIM/WMI dependency -> works on Turkish & English Windows, elevated or non-elevated.
 */
export async function getNetworkInterfaces() {
  const script = `
$nics = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
  Where-Object { $_.NetworkInterfaceType -ne 'Loopback' -and $_.NetworkInterfaceType -ne 'Tunnel' } |
  ForEach-Object {
    try {
      $props = $_.GetIPProperties()
      $ipv4 = @($props.UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.Address.IPAddressToString })
      $masks = @($props.UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and $_.IPv4Mask } | ForEach-Object { $_.IPv4Mask.ToString() })
      $gw = @($props.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.Address.IPAddressToString })
      $dns = @($props.DnsAddresses | Where-Object { $_.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.IPAddressToString })
      $rx = 0; $tx = 0; $iErr = 0; $oErr = 0; $iDisc = 0
      try {
        $stats = $_.GetIPv4Statistics()
        $rx = $stats.BytesReceived; $tx = $stats.BytesSent
        $iErr = $stats.IncomingPacketsWithErrors; $oErr = $stats.OutgoingPacketsWithErrors; $iDisc = $stats.IncomingPacketsDiscarded
      } catch {}
      $macBytes = $_.GetPhysicalAddress().GetAddressBytes()
      $mac = ($macBytes | ForEach-Object { $_.ToString('X2') }) -join ':'
      [PSCustomObject]@{
        id = $_.Id
        name = $_.Name
        description = $_.Description
        type = $_.NetworkInterfaceType.ToString()
        status = $_.OperationalStatus.ToString()
        speedBps = $_.Speed
        mac = $mac
        ipv4 = $ipv4
        masks = $masks
        gateways = $gw
        dnsServers = $dns
        bytesReceived = $rx
        bytesSent = $tx
        incomingErrors = $iErr
        outgoingErrors = $oErr
        incomingDiscarded = $iDisc
      }
    } catch {}
  }
[PSCustomObject]@{ items = @($nics) } | ConvertTo-Json -Depth 5 -Compress
`;

  const res = await runPSJson(script, 10000);
  const rawItems = res.ok ? (res.data?.items ?? res.data) : null;
  const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
  if (items.length > 0) {
    return items.map((n) => ({
      ...n,
      ipv4: Array.isArray(n.ipv4) ? n.ipv4 : n.ipv4 ? [n.ipv4] : [],
      masks: Array.isArray(n.masks) ? n.masks : n.masks ? [n.masks] : [],
      gateways: Array.isArray(n.gateways) ? n.gateways : n.gateways ? [n.gateways] : [],
      dnsServers: Array.isArray(n.dnsServers) ? n.dnsServers : n.dnsServers ? [n.dnsServers] : []
    }));
  }

  // Fallback to Node os.networkInterfaces() if PowerShell fails
  const fallback = [];
  const ifaces = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(ifaces)) {
    const v4 = (addrs || []).filter((a) => a.family === 'IPv4' && !a.internal);
    if (!v4.length) continue;
    fallback.push({
      id: name,
      name,
      description: name,
      type: name.toLowerCase().includes('wi') ? 'Wireless80211' : 'Ethernet',
      status: 'Up',
      speedBps: 0,
      mac: (v4[0].mac || '').toUpperCase(),
      ipv4: v4.map((a) => a.address),
      masks: v4.map((a) => a.netmask),
      gateways: [],
      dnsServers: [],
      bytesReceived: 0,
      bytesSent: 0,
      incomingErrors: 0,
      outgoingErrors: 0,
      incomingDiscarded: 0
    });
  }
  return fallback;
}

/**
 * Determine the primary active internet-facing interface (Up + has IPv4 + has default gateway).
 */
export async function getPrimaryInterface() {
  const all = await getNetworkInterfaces();
  const up = all.filter((n) => n.status === 'Up' && n.ipv4 && n.ipv4.length > 0);
  const withGw = up.filter((n) => n.gateways && n.gateways.length > 0 && n.gateways[0] !== '0.0.0.0');

  // Prefer real physical Ethernet / Wi-Fi over virtual adapters
  const isVirtual = (n) => /vethernet|vmware|virtualbox|hyper-v|vpn|wireguard|tailscale|hamachi|nordlynx|wintun/i.test(`${n.name} ${n.description}`);
  const physical = withGw.filter((n) => !isVirtual(n));
  const primary = physical[0] || withGw[0] || up[0] || all[0] || null;

  const admin = await isAdmin();
  return {
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    uptimeSec: os.uptime(),
    isAdmin: admin,
    primary,
    interfaces: all
  };
}

/**
 * Lightweight live RX/TX Mbps sampler for real-time telemetry chart.
 */
export async function sampleLiveTraffic() {
  const script = `
$nics = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
  Where-Object { $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' -and $_.NetworkInterfaceType -ne 'Tunnel' }
$rx = [int64]0; $tx = [int64]0
$perNic = @()
foreach ($n in $nics) {
  $props = $n.GetIPProperties()
  $hasGw = ($props.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' }).Count -gt 0
  if ($hasGw) {
    $st = $n.GetIPv4Statistics()
    $rx += $st.BytesReceived
    $tx += $st.BytesSent
    $perNic += [PSCustomObject]@{
      name = $n.Name
      rx = $st.BytesReceived
      tx = $st.BytesSent
      speedMbps = [math]::Round($n.Speed / 1000000, 0)
    }
  }
}
[PSCustomObject]@{ rx = $rx; tx = $tx; ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); nics = $perNic } | ConvertTo-Json -Depth 3 -Compress
`;
  const res = await runPSJson(script, 4000);
  if (!res.ok || !res.data) return null;

  const now = res.data;
  let rxMbps = 0;
  let txMbps = 0;
  let rxKBps = 0;
  let txKBps = 0;

  if (prevTrafficSample && now.ts > prevTrafficSample.ts) {
    const dtSec = (now.ts - prevTrafficSample.ts) / 1000;
    const dRx = Math.max(0, now.rx - prevTrafficSample.rx);
    const dTx = Math.max(0, now.tx - prevTrafficSample.tx);
    rxKBps = Math.round((dRx / dtSec / 1024) * 10) / 10;
    txKBps = Math.round((dTx / dtSec / 1024) * 10) / 10;
    rxMbps = Math.round(((dRx * 8) / dtSec / 1_000_000) * 100) / 100;
    txMbps = Math.round(((dTx * 8) / dtSec / 1_000_000) * 100) / 100;
  }

  prevTrafficSample = now;
  return {
    ts: now.ts,
    timeLabel: new Date(now.ts).toLocaleTimeString('tr-TR', { hour12: false }),
    rxMbps,
    txMbps,
    rxKBps,
    txKBps,
    totalRxGB: Math.round((now.rx / (1024 ** 3)) * 100) / 100,
    totalTxGB: Math.round((now.tx / (1024 ** 3)) * 100) / 100,
    nics: now.nics
  };
}
