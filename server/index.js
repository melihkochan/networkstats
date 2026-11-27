import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';

import { getPrimaryInterface, sampleLiveTraffic } from './services/systemInfo.js';
import { scanWifi } from './services/wifiScanner.js';
import { scanLanDevices, updateDeviceMeta, probeHostPorts } from './services/lanScanner.js';
import { detectModem, saveManualModemProfile, MODEM_CATALOG } from './services/modemDetector.js';
import { getUpnpSummary, addUpnpPortMapping, deleteUpnpPortMapping } from './services/upnpService.js';
import { connectAndPullModemData, applyModemWifiChannel } from './services/modemControl.js';
import { runSpeedAndBufferbloatTest } from './services/speedTest.js';
import { runDnsBenchmark } from './services/dnsBenchmark.js';
import { runBottleneckAnalysis } from './services/bottleneck.js';
import { getProcessNetworkActivity } from './services/processMonitor.js';
import { runRegionIntelligence, sampleLivePing } from './services/regionIntel.js';
import {
  applyDns,
  restoreDhcpDns,
  flushNetworkCaches,
  discoverOptimalMtu,
  applyMtu,
  getTcpStackAudit,
  applySafeTcpOptimization
} from './services/optimizer.js';
import { buildDiagnosticsReport, answerNetworkQuestion } from './services/diagnostics.js';
import { readStore, saveModemCredentials } from './utils/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3845;
const HOST = '127.0.0.1';

const app = express();
// Full CORS + Chrome/Edge Private Network Access (PNA) support so HTTPS Vercel UI can bridge directly to 127.0.0.1:3845!
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.headers['access-control-request-private-network'] === 'true') {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '2mb' }));

const state = {
  system: null,
  wifi: null,
  lan: null,
  modem: null,
  modemData: null,
  upnp: null,
  speed: null,
  bottleneck: null,
  dns: null,
  processes: null,
  tcpAudit: null,
  mtu: null,
  region: null,
  targetPackageMbps: 100,
  trafficHistory: [],
  pingHistory: [],
  speedTestRunning: false,
  fullScanRunning: false
};

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(type, payload) {
  const msg = JSON.stringify({ type, payload, ts: Date.now() });
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      try { client.send(msg); } catch {}
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({
    type: 'init',
    payload: {
      trafficHistory: state.trafficHistory,
      pingHistory: state.pingHistory,
      speedTestRunning: state.speedTestRunning,
      fullScanRunning: state.fullScanRunning
    }
  }));
});

// Live 2-second RX/TX traffic telemetry loop
let trafficLoopBusy = false;
setInterval(async () => {
  if (wss.clients.size === 0 || trafficLoopBusy) return;
  trafficLoopBusy = true;
  try {
    const sample = await sampleLiveTraffic();
    if (sample) {
      state.trafficHistory.push(sample);
      if (state.trafficHistory.length > 60) state.trafficHistory.shift();
      broadcast('traffic', sample);
    }
  } catch {}
  trafficLoopBusy = false;
}, 2000);

// Live 2.5-second Dual Ping & Lag Spike Monitor (Modem vs Internet 1.1.1.1)
let pingLoopBusy = false;
setInterval(async () => {
  if (wss.clients.size === 0 || pingLoopBusy || state.speedTestRunning) return;
  pingLoopBusy = true;
  try {
    const gw = state.system?.primary?.gateways?.[0] || state.modem?.gatewayIp || '192.168.1.1';
    const sample = await sampleLivePing(gw);
    if (sample) {
      state.pingHistory.push(sample);
      if (state.pingHistory.length > 60) state.pingHistory.shift();
      broadcast('ping', sample);
    }
  } catch {}
  pingLoopBusy = false;
}, 2500);

// ============================================================================
// REST API ROUTES
// ============================================================================

app.get('/api/health', (req, res) => {
  res.json({ ok: true, name: 'Kochan NetPulse', version: '2.0.0', uptimeSec: Math.round(process.uptime()) });
});

app.get('/api/state', async (req, res) => {
  if (!state.system) {
    state.system = await getPrimaryInterface();
  }
  const store = readStore();
  res.json({
    ...state,
    diagnostics: buildDiagnosticsReport(state),
    speedHistory: store.speedHistory || [],
    actionLogs: store.actionLogs || [],
    modemCatalog: MODEM_CATALOG
  });
});

// Master Full Network Scan
app.post('/api/scan/full', async (req, res) => {
  if (state.fullScanRunning) {
    return res.status(409).json({ ok: false, error: 'Tam tarama zaten çalışıyor.' });
  }
  state.fullScanRunning = true;
  broadcast('scan_progress', { step: 'start', percent: 5, message: 'NetPulse KOCHAN tam ağ analizi başlatılıyor...' });

  try {
    state.system = await getPrimaryInterface();
    const gwIp = state.system?.primary?.gateways?.[0] || '';
    broadcast('scan_progress', { step: 'wifi', percent: 20, message: 'Wi-Fi spektrumu, modem ve aktif servisler taranıyor...' });

    const [wifi, modem, upnp, tcpAudit, processes] = await Promise.all([
      scanWifi(),
      detectModem(),
      getUpnpSummary(gwIp),
      getTcpStackAudit(),
      getProcessNetworkActivity()
    ]);
    state.wifi = wifi;
    state.modem = modem;
    state.upnp = upnp;
    state.tcpAudit = tcpAudit;
    state.processes = processes;

    broadcast('scan_progress', { step: 'lan', percent: 52, message: 'Yerel ağdaki cihazlar ve DNS hızları ölçülüyor...' });
    const [lan, dns] = await Promise.all([
      scanLanDevices({ activeSweep: true }),
      runDnsBenchmark()
    ]);
    state.lan = lan;
    state.dns = dns;

    broadcast('scan_progress', { step: 'bottleneck', percent: 76, message: 'Darboğaz haritası ve Türkiye/Avrupa sunucu radarı ölçülüyor...' });
    const [bottleneck, region] = await Promise.all([
      runBottleneckAnalysis(),
      runRegionIntelligence(state, state.targetPackageMbps)
    ]);
    state.bottleneck = bottleneck;
    // Re-run package gap once bottleneck is populated
    state.region = await runRegionIntelligence(state, state.targetPackageMbps);

    const diagnostics = buildDiagnosticsReport(state);
    broadcast('scan_progress', { step: 'done', percent: 100, message: 'Tam tarama tamamlandı!' });
    broadcast('state_updated', { diagnostics });

    res.json({
      ok: true,
      system: state.system,
      wifi: state.wifi,
      lan: state.lan,
      modem: state.modem,
      upnp: state.upnp,
      dns: state.dns,
      bottleneck: state.bottleneck,
      region: state.region,
      processes: state.processes,
      tcpAudit: state.tcpAudit,
      diagnostics
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  } finally {
    state.fullScanRunning = false;
  }
});

// Region, ISP, Gaming Ping Radar & Package Gap Analyzer
app.post('/api/region', async (req, res) => {
  const pkg = Number(req.body?.targetPackageMbps) || state.targetPackageMbps || 100;
  state.targetPackageMbps = pkg;
  if (!state.system) state.system = await getPrimaryInterface();
  state.region = await runRegionIntelligence(state, pkg);
  res.json({ ok: true, region: state.region, diagnostics: buildDiagnosticsReport(state) });
});

// Individual Scanners
app.get('/api/system', async (req, res) => {
  state.system = await getPrimaryInterface();
  res.json(state.system);
});

app.get('/api/wifi', async (req, res) => {
  state.wifi = await scanWifi();
  res.json({ wifi: state.wifi, diagnostics: buildDiagnosticsReport(state) });
});

app.get('/api/devices', async (req, res) => {
  const activeSweep = req.query.quick !== '1';
  state.lan = await scanLanDevices({ activeSweep });
  res.json({ lan: state.lan, diagnostics: buildDiagnosticsReport(state) });
});

app.post('/api/devices/:mac/meta', (req, res) => {
  const mac = decodeURIComponent(req.params.mac);
  const { label, trusted } = req.body || {};
  const saved = updateDeviceMeta(mac, { label, trusted });
  if (state.lan?.devices) {
    for (const d of state.lan.devices) {
      if (d.mac === mac || `ip:${d.ip}` === mac) {
        if (label !== undefined) d.label = saved.label;
        if (trusted !== undefined) d.trusted = saved.trusted;
      }
    }
  }
  res.json({ ok: true, saved });
});

app.get('/api/devices/:ip/ports', async (req, res) => {
  const ip = req.params.ip;
  const openPorts = await probeHostPorts(ip, [21, 22, 23, 53, 80, 443, 445, 554, 3389, 5000, 8000, 8080, 8443]);
  res.json({ ok: true, ip, openPorts });
});

// Modem Auto-Detect, Manual Profile, Direct Login & Channel Apply
app.get('/api/modem/detect', async (req, res) => {
  if (!state.system) state.system = await getPrimaryInterface();
  const gwIp = state.system?.primary?.gateways?.[0] || '';
  const [modem, upnp] = await Promise.all([detectModem(), getUpnpSummary(gwIp)]);
  state.modem = modem;
  state.upnp = upnp;
  res.json({ modem, upnp, diagnostics: buildDiagnosticsReport(state) });
});

app.post('/api/modem/profile', async (req, res) => {
  const profile = saveManualModemProfile(req.body || {});
  state.modem = await detectModem();
  res.json({ ok: true, profile, modem: state.modem });
});

app.post('/api/modem/connect', async (req, res) => {
  const result = await connectAndPullModemData(req.body || {});
  if (result.ok) {
    state.modemData = result;
  }
  res.json({ ...result, diagnostics: buildDiagnosticsReport(state) });
});

app.delete('/api/modem/credentials', (req, res) => {
  saveModemCredentials(null);
  if (state.modem) state.modem.hasSavedCredentials = false;
  res.json({ ok: true, message: 'Kayıtlı modem giriş bilgileri silindi.' });
});

app.post('/api/modem/wifi-channel', async (req, res) => {
  const result = await applyModemWifiChannel(req.body || {});
  res.json(result);
});

// UPnP One-Click Port Forwarding
app.get('/api/upnp', async (req, res) => {
  const gwIp = state.system?.primary?.gateways?.[0] || '';
  state.upnp = await getUpnpSummary(gwIp);
  res.json(state.upnp);
});

app.post('/api/upnp/port', async (req, res) => {
  const gwIp = state.system?.primary?.gateways?.[0] || '';
  const result = await addUpnpPortMapping({ ...(req.body || {}), preferredHost: gwIp });
  if (result.ok) state.upnp = await getUpnpSummary(gwIp);
  res.json({ ...result, upnp: state.upnp });
});

app.delete('/api/upnp/port', async (req, res) => {
  const gwIp = state.system?.primary?.gateways?.[0] || '';
  const result = await deleteUpnpPortMapping({ ...(req.body || {}), preferredHost: gwIp });
  if (result.ok) state.upnp = await getUpnpSummary(gwIp);
  res.json({ ...result, upnp: state.upnp });
});

// Speed Test + Bufferbloat + Bottleneck
app.post('/api/speedtest', async (req, res) => {
  if (state.speedTestRunning) {
    return res.status(409).json({ ok: false, error: 'Hız testi zaten çalışıyor.' });
  }
  state.speedTestRunning = true;
  try {
    const result = await runSpeedAndBufferbloatTest((progress) => {
      broadcast('speedtest_progress', progress);
    });
    if (result.ok) state.speed = result;
    const store = readStore();
    res.json({
      ...result,
      speedHistory: store.speedHistory || [],
      diagnostics: buildDiagnosticsReport(state)
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  } finally {
    state.speedTestRunning = false;
  }
});

app.post('/api/bottleneck', async (req, res) => {
  state.bottleneck = await runBottleneckAnalysis();
  res.json({ bottleneck: state.bottleneck, diagnostics: buildDiagnosticsReport(state) });
});

// Processes
app.get('/api/processes', async (req, res) => {
  state.processes = await getProcessNetworkActivity();
  res.json(state.processes);
});

// DNS Benchmark & Windows 1-Click Optimizer
app.post('/api/dns/benchmark', async (req, res) => {
  state.dns = await runDnsBenchmark();
  res.json({ dns: state.dns, diagnostics: buildDiagnosticsReport(state) });
});

app.post('/api/optimize/dns', async (req, res) => {
  const result = await applyDns(req.body || {});
  if (result.ok) state.system = await getPrimaryInterface();
  res.json({ ...result, system: state.system, actionLogs: readStore().actionLogs || [] });
});

app.post('/api/optimize/dns/restore', async (req, res) => {
  const result = await restoreDhcpDns(req.body?.interfaceName);
  if (result.ok) state.system = await getPrimaryInterface();
  res.json({ ...result, system: state.system, actionLogs: readStore().actionLogs || [] });
});

app.post('/api/optimize/flush', async (req, res) => {
  const result = await flushNetworkCaches();
  res.json({ ...result, actionLogs: readStore().actionLogs || [] });
});

app.post('/api/optimize/mtu/discover', async (req, res) => {
  state.mtu = await discoverOptimalMtu(req.body?.target || '1.1.1.1');
  res.json(state.mtu);
});

app.post('/api/optimize/mtu/apply', async (req, res) => {
  const result = await applyMtu(req.body || {});
  res.json({ ...result, actionLogs: readStore().actionLogs || [] });
});

app.get('/api/optimize/tcp', async (req, res) => {
  state.tcpAudit = await getTcpStackAudit();
  res.json(state.tcpAudit);
});

app.post('/api/optimize/tcp/apply', async (req, res) => {
  const result = await applySafeTcpOptimization();
  if (result.ok) state.tcpAudit = await getTcpStackAudit();
  res.json({ ...result, tcpAudit: state.tcpAudit, actionLogs: readStore().actionLogs || [] });
});

// Smart Assistant Q&A & Report Export
app.post('/api/assistant/ask', (req, res) => {
  const { question } = req.body || {};
  const reply = answerNetworkQuestion(question, state);
  res.json({ ok: true, ...reply });
});

app.get('/api/report/export', (req, res) => {
  const diagnostics = buildDiagnosticsReport(state);
  res.setHeader('Content-Disposition', `attachment; filename="netpulse-kochan-rapor-${Date.now()}.json"`);
  res.json({
    app: 'NetPulse KOCHAN',
    exportedAt: new Date().toISOString(),
    diagnostics,
    system: state.system,
    wifi: state.wifi,
    lan: state.lan,
    modem: state.modem,
    upnp: state.upnp,
    speed: state.speed,
    bottleneck: state.bottleneck,
    region: state.region,
    dns: state.dns,
    tcpAudit: state.tcpAudit
  });
});

// Serve Built React Frontend (SPA fallback)
const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

server.listen(PORT, HOST, () => {
  console.log(`\n  ⚡ Kochan NetPulse sunucusu hazır: http://${HOST}:${PORT}\n`);
});
