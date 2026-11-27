import http from 'http';
import https from 'https';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import WebSocket from 'ws';
import { addActionLog, getModemCredentials, saveModemCredentials } from '../utils/store.js';
import { detectModem } from './modemDetector.js';

function routerRequest(urlStr, { method = 'GET', headers = {}, body = null, timeoutMs = 6000 } = {}) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const client = u.protocol === 'https:' ? https : http;
      const req = client.request(
        {
          hostname: u.hostname,
          port: u.port || (u.protocol === 'https:' ? 443 : 80),
          path: u.pathname + u.search,
          method,
          timeout: timeoutMs,
          rejectUnauthorized: false,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) NetPulse-KOCHAN/2.0',
            ...headers
          }
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            if (data.length < 512000) data += chunk;
          });
          res.on('end', () => {
            const setCookies = (res.headers['set-cookie'] || []).map((c) => c.split(';')[0]);
            resolve({
              ok: res.statusCode >= 200 && res.statusCode < 400,
              status: res.statusCode,
              headers: res.headers,
              cookies: setCookies,
              text: data,
              json: (() => {
                try { return JSON.parse(data); } catch { return null; }
              })()
            });
          });
        }
      );
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'Zaman aşımı' }); });
      req.on('error', (err) => resolve({ ok: false, error: err.message }));
      if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
      req.end();
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

// ============================================================================
// ADAPTER 1: KEENETIC RCI API
// ============================================================================
async function keeneticLogin(baseUrl, username, password) {
  const challenge = await routerRequest(`${baseUrl}/auth`);
  if (challenge.status === 200) {
    return { ok: true, cookie: challenge.cookies.join('; ') };
  }
  const realm = challenge.headers?.['x-ndm-realm'] || '';
  const nonce = challenge.headers?.['x-ndm-challenge'] || '';
  const cookie = challenge.cookies?.join('; ') || '';
  if (!realm || !nonce) return { ok: false, error: 'Keenetic RCI doğrulama başlıkları alınamadı' };

  const md5 = crypto.createHash('md5').update(`${username}:${realm}:${password}`).digest('hex');
  const sha = crypto.createHash('sha256').update(`${nonce}${md5}`).digest('hex');

  const authRes = await routerRequest(`${baseUrl}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ login: username, password: sha })
  });

  if (!authRes.ok) return { ok: false, error: 'Keenetic kullanıcı adı veya şifre hatalı (HTTP ' + authRes.status + ')' };
  return { ok: true, cookie: [...(challenge.cookies || []), ...(authRes.cookies || [])].join('; ') };
}

async function keeneticCollect(baseUrl, username, password) {
  const login = await keeneticLogin(baseUrl, username, password);
  if (!login.ok) return login;

  const rciRes = await routerRequest(`${baseUrl}/rci/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: login.cookie },
    body: JSON.stringify([{ show: { system: {} } }, { show: { version: {} } }, { show: { interface: {} } }, { show: { ip: { hotspot: {} } } }])
  });
  if (!rciRes.ok || !Array.isArray(rciRes.json)) return { ok: false, error: 'Keenetic RCI verisi okunamadı' };

  const [sysObj, verObj, ifaceObj, hotspotObj] = rciRes.json;
  const sys = sysObj?.show?.system || {};
  const ver = verObj?.show?.version || {};
  const ifaces = ifaceObj?.show?.interface || {};
  const hosts = hotspotObj?.show?.ip?.hotspot?.host || [];

  const wifiRadios = [];
  const lineStats = {};
  for (const [key, val] of Object.entries(ifaces)) {
    if (/WifiMaster/i.test(key)) {
      wifiRadios.push({ id: key, band: key.includes('1') ? '5 GHz' : '2.4 GHz', channel: val.channel || val.state?.channel || 'Otomatik', txPower: val.power || '', state: val.state || 'up' });
    }
    if (val.dsl || /Dsl/i.test(key)) {
      lineStats.connectionType = 'xDSL';
      lineStats.downRateMbps = val.dsl?.['downstream-rate'] ? Math.round(val.dsl['downstream-rate'] / 100) / 10 : null;
      lineStats.upRateMbps = val.dsl?.['upstream-rate'] ? Math.round(val.dsl['upstream-rate'] / 100) / 10 : null;
      lineStats.snrDownDb = val.dsl?.['downstream-snr-margin'] ?? null;
      lineStats.snrUpDb = val.dsl?.['upstream-snr-margin'] ?? null;
      lineStats.attenDownDb = val.dsl?.['downstream-attenuation'] ?? null;
    }
    if (val.defaultgw && val.address) {
      lineStats.wanIp = val.address;
      lineStats.uptimeSec = val.uptime || sys.uptime;
    }
  }

  return {
    ok: true,
    adapterUsed: 'keenetic_rci',
    canAutoChangeChannel: true,
    system: {
      model: ver.model || 'Keenetic',
      firmware: ver.release || ver.title || '',
      uptimeSec: Number(sys.uptime) || null,
      cpuLoadPercent: Number(sys.cpuload) || null
    },
    lineStats,
    wifiRadios,
    clients: hosts.map((h) => ({ name: h.name || h.hostname || 'Cihaz', ip: h.ip || '', mac: (h.mac || '').toUpperCase(), active: Boolean(h.active), interface: h.interface?.name || (h.ap ? 'Wi-Fi' : 'Kablolu') })),
    logs: ['Keenetic RCI API ile doğrudan bağlantı kuruldu']
  };
}

async function keeneticChangeChannel(baseUrl, username, password, { band, channel }) {
  const login = await keeneticLogin(baseUrl, username, password);
  if (!login.ok) return login;
  const master = band === '5 GHz' ? 'WifiMaster1' : 'WifiMaster0';
  const res = await routerRequest(`${baseUrl}/rci/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: login.cookie },
    body: JSON.stringify([{ interface: { [master]: { channel: String(channel) } } }, { system: { configuration: { save: {} } } }])
  });
  return res.ok
    ? { ok: true, message: `Keenetic ${band} (${master}) kanalı ${channel} olarak güncellendi!` }
    : { ok: false, error: 'Keenetic kanal değişikliği reddedildi' };
}

// ============================================================================
// ADAPTER 2: OPENWRT uBUS JSON-RPC
// ============================================================================
async function openwrtCollect(baseUrl, username, password) {
  const loginRes = await routerRequest(`${baseUrl}/ubus`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'call', params: ['00000000000000000000000000000000', 'session', 'login', { username, password }] })
  });
  const token = loginRes.json?.result?.[1]?.ubus_rpc_session;
  if (!token) return { ok: false, error: 'OpenWrt uBUS girişi başarısız' };

  const call = (obj, method, args = {}) =>
    routerRequest(`${baseUrl}/ubus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'call', params: [token, obj, method, args] })
    });

  const [boardRes, infoRes, wifiRes, leasesRes] = await Promise.all([
    call('system', 'board'), call('system', 'info'), call('network.wireless', 'status'), call('luci-rpc', 'getDHCPLeases')
  ]);

  const board = boardRes.json?.result?.[1] || {};
  const info = infoRes.json?.result?.[1] || {};
  const wifiObj = wifiRes.json?.result?.[1] || {};
  const leases = leasesRes.json?.result?.[1]?.dhcp_leases || [];

  return {
    ok: true,
    adapterUsed: 'openwrt_ubus',
    canAutoChangeChannel: true,
    system: { model: board.model || 'OpenWrt Router', firmware: board.release?.description || '', uptimeSec: info.uptime || null },
    lineStats: {},
    wifiRadios: Object.entries(wifiObj).map(([id, r]) => ({ id, band: r.config?.band === '5g' || Number(r.config?.channel) > 14 ? '5 GHz' : '2.4 GHz', channel: r.config?.channel || 'auto', htmode: r.config?.htmode || '', state: r.up ? 'up' : 'down' })),
    clients: leases.map((l) => ({ name: l.hostname || 'Cihaz', ip: l.ipaddr || '', mac: (l.macaddr || '').toUpperCase(), active: true, interface: 'DHCP' })),
    logs: ['OpenWrt uBUS JSON-RPC ile bağlantı kuruldu']
  };
}

// ============================================================================
// ADAPTER 3: MIKROTIK REST API
// ============================================================================
async function mikrotikCollect(baseUrl, username, password) {
  const auth = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
  const [resSys, resLease, resWifi] = await Promise.all([
    routerRequest(`${baseUrl}/rest/system/resource`, { headers: { Authorization: auth } }),
    routerRequest(`${baseUrl}/rest/ip/dhcp-server/lease`, { headers: { Authorization: auth } }),
    routerRequest(`${baseUrl}/rest/interface/wireless`, { headers: { Authorization: auth } })
  ]);
  if (!resSys.ok || !resSys.json) return { ok: false, error: 'MikroTik REST API yanıt vermedi' };
  const sys = resSys.json;
  return {
    ok: true,
    adapterUsed: 'mikrotik_rest',
    canAutoChangeChannel: false,
    system: { model: sys['board-name'] || 'MikroTik', firmware: sys.version || '', uptime: sys.uptime || '', cpuLoadPercent: Number(sys['cpu-load']) || null },
    lineStats: {},
    wifiRadios: (Array.isArray(resWifi.json) ? resWifi.json : []).map((w) => ({ id: w.name, band: (w.band || '').includes('5ghz') ? '5 GHz' : '2.4 GHz', channel: w.frequency || 'auto', ssid: w.ssid || '' })),
    clients: (Array.isArray(resLease.json) ? resLease.json : []).map((l) => ({ name: l['host-name'] || l.comment || 'Cihaz', ip: l.address || '', mac: (l['mac-address'] || '').toUpperCase(), active: l.status === 'bound', interface: 'DHCP' })),
    logs: ['MikroTik REST API ile bağlantı kuruldu']
  };
}

// ============================================================================
// ADAPTER 4: ZYXEL DAL JSON API
// ============================================================================
async function zyxelCollect(baseUrl, username, password) {
  const loginRes = await routerRequest(`${baseUrl}/UserLogin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ Input_Account: username, Input_Passwd: Buffer.from(password).toString('base64'), currLang: 'en', RememberPassword: 0, SHA512_password: false })
  });
  const cookie = (loginRes.cookies || []).join('; ');
  if (!loginRes.ok || (!cookie && loginRes.json?.result !== 'ZCFG_SUCCESS')) {
    return { ok: false, error: 'Zyxel DAL JSON desteklenmedi — Evrensel Tarayıcıya geçiliyor' };
  }
  const [statusRes, lanRes] = await Promise.all([
    routerRequest(`${baseUrl}/cgi-bin/DAL?oid=status`, { headers: { Cookie: cookie } }),
    routerRequest(`${baseUrl}/cgi-bin/DAL?oid=lanhosts`, { headers: { Cookie: cookie } })
  ]);
  const st = statusRes.json?.Object?.[0] || {};
  const dsl = st.DslChannelInfo?.[0] || st.DslLineInfo?.[0] || {};
  return {
    ok: true,
    adapterUsed: 'zyxel_dal',
    canAutoChangeChannel: false,
    system: { model: st.DeviceInfo?.ModelName || 'Zyxel Modem', firmware: st.DeviceInfo?.SoftwareVersion || '' },
    lineStats: {
      connectionType: dsl.UpstreamCurrRate ? 'xDSL' : 'WAN',
      downRateMbps: dsl.DownstreamCurrRate ? Math.round(dsl.DownstreamCurrRate / 100) / 10 : null,
      upRateMbps: dsl.UpstreamCurrRate ? Math.round(dsl.UpstreamCurrRate / 100) / 10 : null,
      maxDownRateMbps: dsl.DownstreamMaxRate ? Math.round(dsl.DownstreamMaxRate / 100) / 10 : null,
      snrDownDb: dsl.DownstreamNoiseMargin ? dsl.DownstreamNoiseMargin / 10 : null,
      attenDownDb: dsl.DownstreamAttenuation ? dsl.DownstreamAttenuation / 10 : null
    },
    wifiRadios: [],
    clients: (lanRes.json?.Object || []).map((h) => ({ name: h.HostName || 'Cihaz', ip: h.IPAddress || '', mac: (h.PhysAddress || '').toUpperCase(), active: Boolean(h.Active), interface: h.X_ZYXEL_ConnectionType || 'LAN/Wi-Fi' })),
    logs: ['Zyxel DAL JSON API ile bağlanıldı']
  };
}

// ============================================================================
// ADAPTER 5: UNIVERSAL + ZTE H-SERIES SMART HEADLESS EDGE CDP ENGINE
// Bulletproof login handling:
//  - Explicitly handles ZTE ZXHN H168A / H298A / H3600 (#Frm_Username, #Frm_Password, #LoginId)
//  - Skips honeypot/hidden inputs (FakePasPassword, _stopFormAutoSubmit, z-index < 0, width 0)
//  - Uses real CDP focus + jQuery/DOM value sync + button click
//  - Checks ONLY VISIBLE error banners (never false-triggers on hidden JS templates!)
//  - Crawls ZTE/TP-Link/Huawei/Zyxel/Asus Turkish & English tabs for DSL SNR/MaxRate/Wi-Fi/Clients!
// ============================================================================
function findLocalBrowserBinary() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function launchCdpSession() {
  const bin = findLocalBrowserBinary();
  if (!bin) throw new Error('Bilgisayarda Microsoft Edge veya Chrome bulunamadı.');

  const port = 19200 + Math.floor(Math.random() * 600);
  const profileDir = path.join(os.tmpdir(), `netpulse_cdp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  fs.mkdirSync(profileDir, { recursive: true });

  const proc = spawn(
    bin,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      '--ignore-certificate-errors',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=1366,900',
      'about:blank'
    ],
    { windowsHide: true, stdio: 'ignore' }
  );

  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try {
      const resp = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await resp.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
  }

  if (!wsUrl) {
    try { proc.kill(); } catch {}
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
    throw new Error('Yerel tarayıcı motoru başlatılamadı.');
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });

  let msgId = 1;
  const pending = new Map();
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result);
      }
    } catch {}
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = msgId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 15000);
      pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); }
      });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evalJs = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return res?.result?.value;
  };

  const close = async () => {
    try { ws.close(); } catch {}
    try { proc.kill('SIGKILL'); } catch {}
    await new Promise((r) => setTimeout(r, 250));
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');

  return { send, evalJs, close };
}

function parseUniversalRouterText(allText) {
  const lineStats = {};
  const wifiRadios = [];
  const metrics = [];

  const grab = (label, regex, unit = '') => {
    const m = allText.match(regex);
    if (m && m[1]) {
      const val = m[1].trim();
      metrics.push({ label, value: `${val}${unit ? ' ' + unit : ''}` });
      return val;
    }
    return null;
  };

  // VDSL / ADSL Down & Up SNR Margin (supports Turkish ZTE "Gürültü Marjı", "SNR Marjı", "SNR Margin")
  const snrPair = allText.match(/(?:SNR\s*Margin|Gürültü\s*Marj[ıi]|Noise\s*Margin)[^\n\d-]{0,45}(\d+(?:[.,]\d+)?)\s*(?:dB)?[\s/|]+(\d+(?:[.,]\d+)?)/i);
  if (snrPair) {
    lineStats.snrDownDb = parseFloat(snrPair[1].replace(',', '.'));
    lineStats.snrUpDb = parseFloat(snrPair[2].replace(',', '.'));
    metrics.push({ label: 'SNR Margin (Down / Up)', value: `${lineStats.snrDownDb} dB / ${lineStats.snrUpDb} dB` });
  } else {
    const snrDown = grab('SNR Margin', /(?:SNR\s*Margin|Gürültü\s*Marj[ıi]|Noise\s*Margin)[^\n\d-]{0,40}(\d+(?:[.,]\d+)?)/i, 'dB');
    if (snrDown) lineStats.snrDownDb = parseFloat(snrDown.replace(',', '.'));
  }

  // Line Attenuation (Hat Zayıflaması)
  const attenPair = allText.match(/(?:Line\s*Attenuation|Hat\s*Zay[ıi]flamas[ıi]|Zay[ıi]flama|Attenuation)[^\n\d]{0,45}(\d+(?:[.,]\d+)?)\s*(?:dB)?[\s/|]+(\d+(?:[.,]\d+)?)/i);
  if (attenPair) {
    lineStats.attenDownDb = parseFloat(attenPair[1].replace(',', '.'));
    lineStats.attenUpDb = parseFloat(attenPair[2].replace(',', '.'));
    metrics.push({ label: 'Hat Zayıflaması (Down / Up)', value: `${lineStats.attenDownDb} dB / ${lineStats.attenUpDb} dB` });
  } else {
    const atten = grab('Hat Zayıflaması', /(?:Line\s*Attenuation|Hat\s*Zay[ıi]flamas[ıi]|Attenuation)[^\n\d]{0,40}(\d+(?:[.,]\d+)?)/i, 'dB');
    if (atten) lineStats.attenDownDb = parseFloat(atten.replace(',', '.'));
  }

  // Current Sync Rate (Mevcut Hat Hızı / Gerçek Hız / Actual Rate)
  const ratePair = allText.match(/(?:Current\s*Rate|Actual\s*(?:Data\s*)?Rate|Line\s*Rate|Mevcut\s*H[ıi]z|Ger[çc]ek\s*H[ıi]z|Veri\s*H[ıi]z[ıi])[^\n\d]{0,45}(\d+(?:[.,]\d+)?)\s*(?:kbps|mbps)?[\s/|]+(\d+(?:[.,]\d+)?)/i);
  const toMbps = (raw) => {
    const num = parseFloat(String(raw).replace(',', '.'));
    if (Number.isNaN(num)) return null;
    return num > 500 ? Math.round((num / 1000) * 10) / 10 : num;
  };
  if (ratePair) {
    const a = toMbps(ratePair[1]);
    const b = toMbps(ratePair[2]);
    // Downstream is typically higher than upstream on VDSL
    lineStats.downRateMbps = Math.max(a, b);
    lineStats.upRateMbps = Math.min(a, b);
    metrics.push({ label: 'Modem Senkron Hızı (Down / Up)', value: `${lineStats.downRateMbps} / ${lineStats.upRateMbps} Mbps` });
  } else {
    const downRate = grab('Mevcut Hat Hızı', /(?:Current\s*Rate|Actual\s*(?:Data\s*)?Rate|Line\s*Rate|Mevcut\s*H[ıi]z|Ger[çc]ek\s*H[ıi]z)[^\n\d]{0,45}(\d+(?:[.,]\d+)?\s*(?:kbps|mbps)?)/i);
    if (downRate) lineStats.downRateMbps = toMbps(downRate);
  }

  // Max Attainable Rate (Maksimum Ulaşılabilir Hız)
  const maxPair = allText.match(/(?:Max(?:imum)?\s*(?:Attainable\s*)?Rate|Attainable\s*Rate|Maksimum\s*(?:Ula[şs][ıi]labilir\s*)?H[ıi]z|Ula[şs][ıi]labilir\s*H[ıi]z)[^\n\d]{0,45}(\d+(?:[.,]\d+)?)\s*(?:kbps|mbps)?[\s/|]+(\d+(?:[.,]\d+)?)/i);
  if (maxPair) {
    lineStats.maxDownRateMbps = Math.max(toMbps(maxPair[1]), toMbps(maxPair[2]));
    lineStats.maxUpRateMbps = Math.min(toMbps(maxPair[1]), toMbps(maxPair[2]));
    metrics.push({ label: 'Maks. Hat Kapasitesi', value: `${lineStats.maxDownRateMbps} / ${lineStats.maxUpRateMbps} Mbps` });
  } else {
    const maxRate = grab('Maks. Hat Kapasitesi', /(?:Max(?:imum)?\s*Rate|Attainable\s*Rate|Maksimum\s*H[ıi]z|Ula[şs][ıi]labilir\s*H[ıi]z)[^\n\d]{0,45}(\d+(?:[.,]\d+)?\s*(?:kbps|mbps)?)/i);
    if (maxRate) lineStats.maxDownRateMbps = toMbps(maxRate);
  }

  // Fiber Optical Power
  const rxPower = grab('Fiber Optik Güç (RX)', /(?:RX\s*Optical\s*Power|Receive\s*Optical\s*Power|Optik\s*Al[ıi]m\s*G[üu]c[üu]|RX\s*Power)[^\n\d-]{0,30}(-\d+(?:[.,]\d+)?)/i, 'dBm');
  if (rxPower) lineStats.opticalRxDbm = parseFloat(rxPower.replace(',', '.'));

  // CRC / FEC
  const crc = grab('CRC Hataları', /(?:CRC\s*Errors?|CRC\s*Hata(?:lar[ıi])?)[^\n\d]{0,30}(\d+)/i);
  if (crc) lineStats.crcErrors = parseInt(crc, 10);

  // WAN IP & Uptime
  const wanIp = grab('WAN IP Adresi', /(?:WAN\s*IP|IPv4\s*Adresi|External\s*IP|[İI]nternet\s*IP)[^\n\d]{0,35}(\d{1,3}(?:\.\d{1,3}){3})/i);
  if (wanIp && !wanIp.startsWith('192.168.')) lineStats.wanIp = wanIp;

  const uptime = grab('Çalışma Süresi', /(?:System\s*Up\s*Time|Uptime|[ÇC]al[ıi][şs]ma\s*S[üu]resi)[^\n:]{0,15}[:\s]+([^\n]{3,38})/i);
  if (uptime) lineStats.uptime = uptime;

  const fw = grab('Yazılım Sürümü', /(?:Software\s*Version|Firmware\s*Version|Yaz[ıi]l[ıi]m\s*S[üu]r[üu]m[üu])[^\n:]{0,15}[:\s]+([A-Za-z0-9._\-() ]{4,42})/i);

  // Extract Wi-Fi channels seen inside modem settings
  const chMatches = [...allText.matchAll(/(?:Kanal|Channel)[^\n\d]{0,20}(Otomatik|Auto|\d{1,3})/gi)];
  const seenCh = new Set();
  for (const m of chMatches) {
    const chVal = m[1];
    if (seenCh.has(chVal)) continue;
    seenCh.add(chVal);
    const num = parseInt(chVal, 10);
    if (chVal === 'Otomatik' || chVal === 'Auto' || (num >= 1 && num <= 165)) {
      wifiRadios.push({
        id: `modem_ch_${wifiRadios.length + 1}`,
        band: !Number.isNaN(num) && num > 14 ? '5 GHz' : '2.4 GHz / Auto',
        channel: chVal
      });
    }
  }

  // Extract MAC addresses visible on connected devices pages
  const macMatches = [...allText.matchAll(/([0-9A-Fa-f]{2}(?:[:-][0-9A-Fa-f]{2}){5})/g)];
  const uniqueMacs = [...new Set(macMatches.map((m) => m[1].toUpperCase().replace(/-/g, ':')))];

  return { lineStats, wifiRadios: wifiRadios.slice(0, 4), metrics, firmware: fw || '', detectedMacCount: uniqueMacs.length };
}

async function universalCdpConnect(baseUrl, username, password, { applyChannel = null } = {}) {
  const logs = [];
  let cdp = null;
  try {
    logs.push(`Akıllı Tarayıcı Motoru başlatılıyor → ${baseUrl}`);
    cdp = await launchCdpSession();
    await cdp.send('Page.navigate', { url: baseUrl });
    await new Promise((r) => setTimeout(r, 2400));

    // Step 1: Smart Login targeting real visible inputs (special-cased for ZTE H168A/H298A + generic for all others!)
    const loginAttempt = await cdp.evalJs(`(() => {
      const isTrulyVisible = (el) => {
        if (!el || el.disabled || el.readOnly) return false;
        const st = window.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
        const z = parseInt(st.zIndex, 10);
        if (!Number.isNaN(z) && z < 0) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 12 && rect.height > 10;
      };

      const setVal = (el, val) => {
        el.focus();
        const proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
        if (proto && proto.set) proto.set.call(el, val);
        else el.value = val;
        if (window.jQuery) {
          try { window.jQuery(el).val(val).trigger('input').trigger('change'); } catch {}
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', bubbles: true }));
      };

      const userStr = ${JSON.stringify(username)};
      const passStr = ${JSON.stringify(password)};

      // Special fast-path for ZTE ZXHN H168A / H298A / H3600 / F660!
      const zteUser = document.getElementById('Frm_Username');
      const ztePass = document.getElementById('Frm_Password');
      const zteBtn = document.getElementById('LoginId');
      if (ztePass && zteBtn) {
        if (zteUser && userStr) setVal(zteUser, userStr);
        setVal(ztePass, passStr);
        // Check if ZTE lockout timer is active
        const lockDisabled = zteBtn.disabled || ztePass.disabled;
        if (lockDisabled) {
          return { foundForm: true, locked: true, method: 'ZTE H-Series (Kilitli)' };
        }
        zteBtn.click();
        return { foundForm: true, method: 'ZTE H-Series (#Frm_Username + #Frm_Password + #LoginId)', clickedButton: '#LoginId' };
      }

      // Generic path across document & iframes (strict visibility check to ignore honeypots like FakePasPassword!)
      const docs = [document];
      for (const f of document.querySelectorAll('iframe, frame')) {
        try { if (f.contentDocument) docs.push(f.contentDocument); } catch {}
      }

      for (const doc of docs) {
        const passInputs = [...doc.querySelectorAll('input[type="password"]')]
          .filter(el => isTrulyVisible(el) && !/fake|dummy|honey/i.test((el.id || '') + ' ' + (el.name || '')));
        if (!passInputs.length) continue;

        const passEl = passInputs[0];
        const container = passEl.closest('form, #loginContainer, .login, .login-box') || doc;
        const userCandidates = [...container.querySelectorAll('input[type="text"], input:not([type]), input[type="email"]')]
          .filter(el => el !== passEl && isTrulyVisible(el) && !/fake|stop|search/i.test((el.id || '') + ' ' + (el.name || '')));

        if (userCandidates.length && userStr) {
          setVal(userCandidates[0], userStr);
        }
        setVal(passEl, passStr);

        // Find real submit/login button (avoid language selector / show-password eye buttons!)
        const btnSelectors = [
          'input[type="submit"]',
          'button[type="submit"]',
          '#pc-login-btn',
          '#LoginId',
          '#loginBtn',
          '#login_btn',
          'button[id*="login" i]',
          'input[id*="login" i]',
          'a[id*="login" i]',
          'button[class*="login" i]',
          'a[class*="login" i]'
        ];
        let btn = null;
        for (const sel of btnSelectors) {
          const found = [...container.querySelectorAll(sel)].find(isTrulyVisible);
          if (found) { btn = found; break; }
        }
        if (!btn) {
          // Match by Turkish/English login label text
          btn = [...container.querySelectorAll('button, input[type="button"], a')].find(el => {
            if (!isTrulyVisible(el)) return false;
            const txt = (el.innerText || el.value || '').trim().toLowerCase();
            return /^(giriş|oturum aç|login|log in|sign in|bağlan|tamam|submit)$/i.test(txt);
          });
        }

        if (btn) {
          btn.click();
          return { foundForm: true, method: 'Generic Smart Form', clickedButton: (btn.innerText || btn.value || btn.id || 'button').trim() };
        }
        if (container.tagName === 'FORM') {
          container.submit();
          return { foundForm: true, method: 'form.submit()', clickedButton: 'form.submit()' };
        }
        passEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        passEl.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        return { foundForm: true, method: 'Enter key', clickedButton: 'Enter' };
      }

      return { foundForm: false, title: document.title };
    })()`);

    if (loginAttempt?.locked) {
      return {
        ok: false,
        adapterUsed: 'universal_cdp',
        error: 'Modem çok fazla hatalı deneme nedeniyle geçici olarak kilitlenmiş (yaklaşık 1 dakika bekleyip tekrar deneyin).',
        logs
      };
    }

    if (!loginAttempt?.foundForm) {
      logs.push('Giriş formu algılanmadı (oturum zaten açık olabilir).');
    } else {
      logs.push(`Giriş gönderildi (${loginAttempt.method}), modem paneli bekleniyor...`);
      await new Promise((r) => setTimeout(r, 3600));
    }

    // Step 2: Check post-login state using STRICT visible checks (never match hidden JS templates!)
    const pageDump = await cdp.evalJs(`(() => {
      const isVisible = (el) => {
        if (!el) return false;
        const st = window.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
        const z = parseInt(st.zIndex, 10);
        if (!Number.isNaN(z) && z < 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 5 && r.height > 5;
      };

      const collectText = (doc) => {
        let t = (doc.body && doc.body.innerText) ? doc.body.innerText : '';
        for (const f of doc.querySelectorAll('iframe, frame')) {
          try { if (f.contentDocument) t += '\\n' + collectText(f.contentDocument); } catch {}
        }
        return t;
      };

      const visiblePassInputs = [...document.querySelectorAll('input[type="password"]')]
        .filter(el => isVisible(el) && !/fake|dummy/i.test((el.id || '') + ' ' + (el.name || '')));

      // Check explicitly visible login error boxes (like ZTE #login_error, #login_error_span, #login_error_waittime)
      let visibleErrorText = '';
      for (const sel of ['#login_error', '#login_error_span', '#login_error_waittime', '.error-tips', '.login-error', '[class*="error" i]']) {
        for (const el of document.querySelectorAll(sel)) {
          if (isVisible(el)) {
            const txt = (el.innerText || '').trim();
            if (txt.length >= 3 && txt.length <= 220) {
              visibleErrorText += (visibleErrorText ? ' | ' : '') + txt;
            }
          }
        }
      }

      const logOffVisible = isVisible(document.getElementById('logOff')) || isVisible(document.getElementById('LogOffLnk'));
      const navItems = [...document.querySelectorAll('#mainNavigator li, #mainNavigator a, nav a, .menu a, .nav a')]
        .filter(isVisible)
        .map(el => (el.innerText || '').trim())
        .filter(Boolean);

      return {
        url: location.href,
        title: document.title,
        stillOnLogin: visiblePassInputs.length > 0 && !logOffVisible,
        visibleErrorText,
        logOffVisible,
        navItems: navItems.slice(0, 20),
        text: collectText(document).slice(0, 30000)
      };
    })()`);

    let screenshotDataUrl = null;
    try {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      if (shot?.data) screenshotDataUrl = `data:image/png;base64,${shot.data}`;
    } catch {}

    if (pageDump?.stillOnLogin) {
      const exactErr = pageDump.visibleErrorText
        ? `Modem mesajı: "${pageDump.visibleErrorText}"`
        : 'Modem giriş ekranı geçilemedi — kullanıcı adı/şifreyi veya başka bir tarayıcı sekmesinde zaten açık modem oturumu olup olmadığını kontrol edin (ZTE modemler aynı anda tek oturuma izin verir!).';
      return {
        ok: false,
        adapterUsed: 'universal_cdp',
        error: exactErr,
        screenshotDataUrl,
        logs
      };
    }

    let combinedText = pageDump?.text || '';
    logs.push(`Modem oturumu açıldı! Panel: "${pageDump?.title || baseUrl}"`);
    if (pageDump?.navItems?.length) {
      logs.push(`Algılanan menüler: ${pageDump.navItems.slice(0, 6).join(', ')}`);
    }

    // Step 3: Crawl key modem sections (İnternet/DSL, Yerel Ağ/WLAN/Wi-Fi, Durum/WAN)
    const crawlTargets = [
      ['internet', 'İNTERNET', 'dsl', 'xdsl', 'wan'],
      ['yerel ağ', 'wlan', 'wi-fi', 'wifi', 'kablosuz', 'wireless'],
      ['durum', 'status', 'cihaz bilgisi', 'bağlı cihaz']
    ];

    for (const group of crawlTargets) {
      const clicked = await cdp.evalJs(`(() => {
        const keywords = ${JSON.stringify(group)};
        const isVisible = (el) => {
          const st = window.getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 5 && r.height > 5;
        };
        const docs = [document];
        for (const f of document.querySelectorAll('iframe, frame')) {
          try { if (f.contentDocument) docs.push(f.contentDocument); } catch {}
        }
        for (const doc of docs) {
          for (const el of doc.querySelectorAll('#mainNavigator li, #mainNavigator a, .menuItem, .menu a, a, li, button, span')) {
            if (!isVisible(el)) continue;
            const txt = (el.innerText || '').trim().toLowerCase();
            if (txt.length >= 2 && txt.length <= 34 && keywords.some(k => txt === k || txt.includes(k))) {
              el.click();
              return txt;
            }
          }
        }
        return null;
      })()`);

      if (clicked) {
        await new Promise((r) => setTimeout(r, 1700));
        // If inside ZTE Internet or Local Network, also try clicking DSL / WLAN sub-tab on left sidebar!
        await cdp.evalJs(`(() => {
          for (const el of document.querySelectorAll('#menuTree a, .subMenu a, li, span, a')) {
            const txt = (el.innerText || '').trim().toLowerCase();
            if (/^(dsl|xdsl|dsl bilgisi|wlan|kablosuz|bağlı cihazlar|durum)$/i.test(txt)) {
              el.click();
              return txt;
            }
          }
          return null;
        })()`);
        await new Promise((r) => setTimeout(r, 1200));

        const subText = await cdp.evalJs(`(() => {
          const collect = (d) => {
            let t = d.body ? d.body.innerText : '';
            for (const f of d.querySelectorAll('iframe, frame')) {
              try { if (f.contentDocument) t += '\\n' + collect(f.contentDocument); } catch {}
            }
            return t;
          };
          return collect(document).slice(0, 18000);
        })()`);
        if (subText) {
          combinedText += '\n' + subText;
          logs.push(`Bölüm okundu: "${clicked}"`);
        }

        // Capture a fresh screenshot on the DSL/Status page if richer than landing page
        try {
          const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
          if (shot2?.data && !screenshotDataUrl) screenshotDataUrl = `data:image/png;base64,${shot2.data}`;
        } catch {}
      }
    }

    // Optional: Automated Wi-Fi channel apply
    let channelApplyResult = null;
    if (applyChannel?.channel) {
      logs.push(`Wi-Fi kanal menüsü aranıyor (Hedef: Kanal ${applyChannel.channel})...`);
      const chRes = await cdp.evalJs(`(() => {
        const target = String(${JSON.stringify(applyChannel.channel)});
        const docs = [document];
        for (const f of document.querySelectorAll('iframe, frame')) {
          try { if (f.contentDocument) docs.push(f.contentDocument); } catch {}
        }
        for (const doc of docs) {
          for (const sel of doc.querySelectorAll('select')) {
            const meta = (sel.id + ' ' + sel.name + ' ' + (sel.closest('tr,div')?.innerText || '')).toLowerCase();
            if (/channel|kanal/.test(meta)) {
              const opt = [...sel.options].find(o => o.value === target || o.text.trim() === target || o.text.includes(' ' + target));
              if (opt) {
                sel.value = opt.value;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                const saveBtn = doc.querySelector('input[type="submit"], button[type="submit"], input[value*="Uygula" i], input[value*="Kaydet" i], input[value*="Apply" i], input[value*="Save" i], button[id*="save" i], button[id*="apply" i]');
                if (saveBtn) {
                  saveBtn.click();
                  return { ok: true, applied: true, selectId: sel.id || sel.name };
                }
                return { ok: true, applied: false, reason: 'Kanal seçildi ancak Kaydet/Uygula butonu otomatik bulunamadı' };
              }
            }
          }
        }
        return { ok: false, reason: 'Aktif sekmede kanal açılır menüsü bulunamadı' };
      })()`);
      channelApplyResult = chRes;
      logs.push(chRes?.applied ? `Kanal ${applyChannel.channel} başarıyla uygulandı!` : `Kanal uygulama notu: ${chRes?.reason || 'Bulunamadı'}`);
    }

    // Politely log out of ZTE so user isn't locked out of their own browser session!
    await cdp.evalJs(`(() => {
      try {
        if (typeof LogOff === 'function') LogOff();
        else document.getElementById('logOff')?.click();
      } catch {}
    })()`);
    await new Promise((r) => setTimeout(r, 400));

    const parsed = parseUniversalRouterText(combinedText);

    return {
      ok: true,
      adapterUsed: 'universal_cdp',
      canAutoChangeChannel: true,
      loggedIn: true,
      system: {
        model: pageDump?.title || 'Modem Arayüzü',
        firmware: parsed.firmware,
        uptime: parsed.lineStats.uptime || ''
      },
      lineStats: parsed.lineStats,
      extractedMetrics: parsed.metrics,
      wifiRadios: parsed.wifiRadios,
      clients: [],
      detectedMacCount: parsed.detectedMacCount,
      rawSummary: combinedText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 75),
      screenshotDataUrl,
      channelApplyResult,
      logs
    };
  } catch (err) {
    return {
      ok: false,
      adapterUsed: 'universal_cdp',
      error: `Modem arayüzüne bağlanılamadı: ${err.message}`,
      logs
    };
  } finally {
    if (cdp) await cdp.close();
  }
}

export async function connectAndPullModemData({ host, username, password, adapter = 'auto', remember = false }) {
  const detection = await detectModem();
  const targetHost = (host || detection.adminUrl || `http://${detection.gatewayIp}`).replace(/\/+$/, '');
  const baseUrl = /^https?:\/\//i.test(targetHost) ? targetHost : `http://${targetHost}`;

  let user = username;
  let pass = password;
  if (!pass && pass !== '') {
    const saved = getModemCredentials();
    if (saved) {
      user = user || saved.username;
      pass = saved.password;
    }
  }
  if (pass === undefined || pass === null) {
    return { ok: false, error: 'Modem kullanıcı adı ve şifresi gerekli.' };
  }

  const chosen = adapter === 'auto' ? detection.adapter || 'universal_cdp' : adapter;
  let result = null;

  if (chosen === 'keenetic_rci') {
    result = await keeneticCollect(baseUrl, user || 'admin', pass);
  } else if (chosen === 'openwrt_ubus') {
    result = await openwrtCollect(baseUrl, user || 'root', pass);
  } else if (chosen === 'mikrotik_rest') {
    result = await mikrotikCollect(baseUrl, user || 'admin', pass);
  } else if (chosen === 'zyxel_dal') {
    result = await zyxelCollect(baseUrl, user || 'admin', pass);
    if (!result.ok) result = await universalCdpConnect(baseUrl, user || 'admin', pass);
  } else {
    // Handles zte_hseries + universal_cdp with exact ZTE H168A/H298A + generic support!
    result = await universalCdpConnect(baseUrl, user || 'admin', pass);
  }

  if (result.ok && remember) {
    saveModemCredentials({ host: baseUrl, username: user || 'admin', password: pass, adapter: result.adapterUsed });
  }

  addActionLog(
    `Modem Bağlantısı (${baseUrl})`,
    result.ok ? 'success' : 'error',
    result.ok ? `Adaptör: ${result.adapterUsed}` : result.error
  );

  return {
    ...result,
    connectedAt: new Date().toISOString(),
    host: baseUrl
  };
}

export async function applyModemWifiChannel({ host, username, password, band = '2.4 GHz', channel, adapter = 'auto' }) {
  const ch = Number(channel);
  if (!Number.isInteger(ch) || ch < 1 || ch > 165) {
    return { ok: false, error: 'Geçersiz Wi-Fi kanal numarası.' };
  }
  const saved = getModemCredentials();
  const detection = await detectModem();
  const baseUrl = (host || saved?.host || detection.adminUrl || `http://${detection.gatewayIp}`).replace(/\/+$/, '');
  const user = username || saved?.username || 'admin';
  const pass = password ?? saved?.password;

  if (pass === undefined) {
    return { ok: false, error: 'Önce modem arayüz bilgilerinizi girip bağlantı kurun.' };
  }

  const chosen = adapter === 'auto' ? saved?.adapter || detection.adapter : adapter;
  let res;
  if (chosen === 'keenetic_rci') {
    res = await keeneticChangeChannel(baseUrl, user, pass, { band, channel: ch });
  } else {
    res = await universalCdpConnect(baseUrl, user, pass, { applyChannel: { band, channel: ch } });
    if (res.ok && !res.channelApplyResult?.applied) {
      res = {
        ok: false,
        needsManualStep: true,
        error: res.channelApplyResult?.reason || 'Bu modem arayüzünde kanal menüsü farklı sekmede — modem panelini açıp Kanal ' + ch + ' seçebilirsiniz.',
        adminUrl: baseUrl,
        screenshotDataUrl: res.screenshotDataUrl,
        logs: res.logs
      };
    } else if (res.ok) {
      res = { ok: true, message: `Modem Wi-Fi kanalı (${band}) başarıyla Kanal ${ch} olarak uygulandı!`, logs: res.logs };
    }
  }

  addActionLog(`Modem Kanal Değişikliği (${band} -> Kanal ${ch})`, res.ok ? 'success' : 'warning', res.message || res.error || '');
  return res;
}
