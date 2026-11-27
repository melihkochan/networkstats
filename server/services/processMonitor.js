import { runCmdUtf8, runPSJson } from '../utils/exec.js';

function classifyProcess(name) {
  const n = (name || '').toLowerCase();
  if (/chrome|msedge|firefox|brave|opera|vivaldi|arc/.test(n)) return 'Tarayıcı';
  if (/steam|epicgames|riot|valorant|league|cs2|discord|eaapp|battlenet|ubisoft|xbox/.test(n)) return 'Oyun & İletişim';
  if (/qbittorrent|utorrent|bittorrent|transmission|idm|aria2|fdm/.test(n)) return 'İndirme / Torrent';
  if (/onedrive|dropbox|googledrive|icloud|megasync|syncthing/.test(n)) return 'Bulut Senkronizasyon';
  if (/spotify|netflix|vlc|obs|zoom|teams|skype|telegram|whatsapp/.test(n)) return 'Medya & Mesajlaşma';
  if (/svchost|system|tiworker|wuauclt|deliveryoptimization|msmpeng|lsass/.test(n)) return 'Windows Sistem';
  if (/node|python|code|cursor|git|docker|wsl/.test(n)) return 'Geliştirici';
  return 'Uygulama';
}

/**
 * Lists active per-process network connections (TCP + UDP) + process CPU/Memory + active socket ranking.
 * Works without CIM/WMI using `netstat -ano` + PowerShell `Get-Process`!
 */
export async function getProcessNetworkActivity() {
  const [netstatRes, procRes] = await Promise.all([
    runCmdUtf8('netstat -ano', 8000),
    runPSJson(
      `Get-Process | ForEach-Object {
        $p = ''
        try { $p = $_.Path } catch {}
        [PSCustomObject]@{
          pid = $_.Id
          name = $_.ProcessName
          memoryMB = [math]::Round($_.WorkingSet64 / 1MB, 1)
          cpuSec = if ($_.CPU) { [math]::Round($_.CPU, 1) } else { 0 }
          path = $p
        }
      } | ConvertTo-Json -Compress`,
      8000
    )
  ]);

  const procMap = new Map();
  if (procRes.ok && Array.isArray(procRes.data)) {
    for (const p of procRes.data) {
      procMap.set(Number(p.pid), p);
    }
  }

  const byPid = new Map();
  const connections = [];

  for (const rawLine of (netstatRes.stdout || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('TCP') && !line.startsWith('UDP')) continue;
    const parts = line.split(/\s+/);
    const proto = parts[0];
    let localAddr = '';
    let remoteAddr = '';
    let state = 'UDP';
    let pid = 0;

    if (proto === 'TCP' && parts.length >= 5) {
      localAddr = parts[1];
      remoteAddr = parts[2];
      state = parts[3];
      pid = parseInt(parts[4], 10);
    } else if (proto === 'UDP' && parts.length >= 4) {
      localAddr = parts[1];
      remoteAddr = parts[2];
      pid = parseInt(parts[3], 10);
    } else {
      continue;
    }

    if (!pid || Number.isNaN(pid)) continue;

    // Extract remote IP/port cleanly (handles IPv4 and [IPv6]:port)
    const lastColon = remoteAddr.lastIndexOf(':');
    const remoteIp = lastColon > 0 ? remoteAddr.slice(0, lastColon).replace(/^\[|\]$/g, '') : remoteAddr;
    const remotePort = lastColon > 0 ? remoteAddr.slice(lastColon + 1) : '*';
    const isExternal =
      remoteIp &&
      remoteIp !== '*' &&
      remoteIp !== '0.0.0.0' &&
      remoteIp !== '::' &&
      remoteIp !== '127.0.0.1' &&
      remoteIp !== '::1' &&
      !remoteIp.startsWith('192.168.') &&
      !remoteIp.startsWith('10.');

    const procInfo = procMap.get(pid) || { pid, name: `PID ${pid}`, memoryMB: 0, cpuSec: 0, path: '' };

    if (!byPid.has(pid)) {
      byPid.set(pid, {
        pid,
        name: procInfo.name,
        category: classifyProcess(procInfo.name),
        memoryMB: procInfo.memoryMB,
        cpuSec: procInfo.cpuSec,
        path: procInfo.path,
        establishedCount: 0,
        externalCount: 0,
        udpCount: 0,
        listeningPorts: [],
        remoteEndpoints: new Set()
      });
    }

    const entry = byPid.get(pid);
    if (proto === 'TCP') {
      if (state === 'ESTABLISHED') {
        entry.establishedCount++;
        if (isExternal) {
          entry.externalCount++;
          if (entry.remoteEndpoints.size < 8) {
            entry.remoteEndpoints.add(`${remoteIp}:${remotePort}`);
          }
        }
      } else if (state === 'LISTENING') {
        const lp = localAddr.slice(localAddr.lastIndexOf(':') + 1);
        if (entry.listeningPorts.length < 8 && !entry.listeningPorts.includes(lp)) {
          entry.listeningPorts.push(lp);
        }
      }
    } else {
      entry.udpCount++;
    }

    if (state === 'ESTABLISHED' && isExternal && connections.length < 120) {
      connections.push({
        pid,
        processName: procInfo.name,
        category: entry.category,
        proto,
        localAddr,
        remoteIp,
        remotePort,
        state
      });
    }
  }

  const processes = [...byPid.values()]
    .map((p) => ({
      ...p,
      remoteEndpoints: [...p.remoteEndpoints],
      totalActive: p.establishedCount + p.udpCount,
      isHeavySuspect:
        p.externalCount >= 6 ||
        (/İndirme|Bulut|Windows Sistem/.test(p.category) && p.externalCount >= 2)
    }))
    .filter((p) => p.establishedCount > 0 || p.udpCount > 0 || p.listeningPorts.length > 0)
    .sort((a, b) => b.externalCount - a.externalCount || b.establishedCount - a.establishedCount || b.udpCount - a.udpCount);

  return {
    sampledAt: new Date().toISOString(),
    totalProcessesWithNet: processes.length,
    totalEstablishedExternal: processes.reduce((s, p) => s + p.externalCount, 0),
    heavySuspects: processes.filter((p) => p.isHeavySuspect).slice(0, 8),
    processes: processes.slice(0, 60),
    activeConnections: connections
  };
}
