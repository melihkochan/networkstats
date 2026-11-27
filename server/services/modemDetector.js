import http from 'http';
import https from 'https';
import { runCmdUtf8 } from '../utils/exec.js';
import { lookupVendor, normalizeMac } from '../utils/oui.js';
import { readStore, writeStore } from '../utils/store.js';
import { getPrimaryInterface } from './systemInfo.js';
import { probeHostPorts } from './lanScanner.js';
import { discoverUpnpGateway } from './upnpService.js';

export const MODEM_CATALOG = [
  { id: 'zte', brand: 'ZTE', models: ['ZXHN H168A V2.0', 'ZXHN H298A', 'ZXHN H3600', 'ZXHN F660', 'ZXHN F670L', 'ZXHN H267A'], adapter: 'zte_hseries', defaultUser: 'admin', ispHint: 'Türk Telekom / Superonline' },
  { id: 'tplink', brand: 'TP-Link', models: ['HC220-G5', 'Archer VR300', 'Archer VR400', 'Archer VR600', 'Archer C6 / AX50', 'TD-W9970', 'VC220-G3u', 'EX20v', 'VX230v'], adapter: 'universal_cdp', defaultUser: 'admin', ispHint: 'Türk Telekom / Özel Router' },
  { id: 'keenetic', brand: 'Keenetic', models: ['Hero DSL', 'Hopper DSL', 'Extra DSL', 'Peak', 'Viva', 'Ultra', 'Omni DSL'], adapter: 'keenetic_rci', defaultUser: 'admin', ispHint: 'Özel Router / TurkNet' },
  { id: 'zyxel', brand: 'Zyxel', models: ['VMG3312-B10B', 'VMG3625-T50B', 'VMG8623-T50B', 'DX3200-B0', 'EX3501-T0', 'DX3301-T0'], adapter: 'zyxel_dal', defaultUser: 'admin', ispHint: 'Türk Telekom / TurkNet' },
  { id: 'huawei', brand: 'Huawei', models: ['HG255s', 'HG8245X6', 'LG8245X6', 'HG658 V2', 'EG8145V5', 'AX3'], adapter: 'universal_cdp', defaultUser: 'admin', ispHint: 'Turkcell Superonline' },
  { id: 'asus', brand: 'ASUS', models: ['DSL-AC51', 'DSL-AC750', 'RT-AX55', 'RT-AX82U', 'TUF Gaming AX3000'], adapter: 'universal_cdp', defaultUser: 'admin', ispHint: 'Özel Router' },
  { id: 'openwrt', brand: 'OpenWrt', models: ['LuCI Router', 'Xiaomi OpenWrt', 'Linksys OpenWrt'], adapter: 'openwrt_ubus', defaultUser: 'root', ispHint: 'Özel Firmware' },
  { id: 'mikrotik', brand: 'MikroTik', models: ['hAP ac2/ac3/ax3', 'RB5009', 'CRS Series'], adapter: 'mikrotik_rest', defaultUser: 'admin', ispHint: 'İleri Düzey Router' },
  { id: 'nokia', brand: 'Nokia', models: ['G-2425G-A', 'G-140W-C', 'Beacon'], adapter: 'universal_cdp', defaultUser: 'admin', ispHint: 'Superonline / Fiber' },
  { id: 'netmaster', brand: 'Netmaster / Kablonet', models: ['Infinity 401', 'CBW-383ZN', 'Ubee'], adapter: 'universal_cdp', defaultUser: 'admin', ispHint: 'Türksat Kablonet' },
  { id: 'other', brand: 'Diğer / Özel Modem', models: ['Tenda', 'AirTies', 'Tilgin', 'Technicolor', 'D-Link', 'Netgear', 'Mercusys', 'AVM FritzBox'], adapter: 'universal_cdp', defaultUser: 'admin', ispHint: 'Evrensel Tarayıcı Bağlantısı' }
];

function decodeHtmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function probeHttp(urlStr, timeoutMs = 2800) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const client = u.protocol === 'https:' ? https : http;
      const req = client.request(
        {
          hostname: u.hostname,
          port: u.port || (u.protocol === 'https:' ? 443 : 80),
          path: u.pathname + u.search,
          method: 'GET',
          timeout: timeoutMs,
          rejectUnauthorized: false,
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) NetPulse-KOCHAN/2.0' }
        },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            if (body.length < 40000) body += chunk;
          });
          res.on('end', () => {
            const titleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
            const rawTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
            resolve({
              ok: true,
              url: urlStr,
              status: res.statusCode,
              server: res.headers['server'] || '',
              location: res.headers['location'] || '',
              wwwAuth: res.headers['www-authenticate'] || '',
              setCookie: (res.headers['set-cookie'] || []).join('; '),
              title: decodeHtmlEntities(rawTitle),
              bodySample: decodeHtmlEntities(body.slice(0, 12000))
            });
          });
        }
      );
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, url: urlStr, error: 'timeout' }); });
      req.on('error', (err) => resolve({ ok: false, url: urlStr, error: err.message }));
      req.end();
    } catch (e) {
      resolve({ ok: false, url: urlStr, error: e.message });
    }
  });
}

async function getGatewayMac(gatewayIp) {
  if (!gatewayIp) return '';
  const res = await runCmdUtf8(`arp -a ${gatewayIp}`, 4000);
  const m = (res.stdout || '').match(/([0-9a-fA-F]{2}(?:-[0-9a-fA-F]{2}){5})/);
  return m ? normalizeMac(m[1]) : '';
}

function fingerprintModem({ vendor, upnp, httpProbe, openPorts, rciProbe, luciProbe }) {
  // Prioritize direct HTTP response of the gateway IP! Only mix UPnP model if UPnP matches gateway IP.
  const gwUpnp = upnp?.matchesGateway ? upnp : null;
  const primaryText = [
    httpProbe?.title || '',
    httpProbe?.server || '',
    httpProbe?.wwwAuth || '',
    httpProbe?.location || '',
    httpProbe?.bodySample || ''
  ].join(' ');

  const secondaryText = [
    vendor || '',
    gwUpnp?.manufacturer || '',
    gwUpnp?.modelName || '',
    gwUpnp?.modelNumber || '',
    gwUpnp?.friendlyName || ''
  ].join(' ');

  const haystack = `${primaryText} ${secondaryText}`;
  const signals = [];
  let brandId = null;
  let brand = null;
  let model = '';
  let adapter = 'universal_cdp';
  let confidence = 'low';

  if (rciProbe?.ok && (rciProbe.status === 200 || rciProbe.status === 401) && /keenetic|ndm|rci/i.test(`${rciProbe.bodySample} ${rciProbe.server} ${haystack}`)) {
    brandId = 'keenetic'; brand = 'Keenetic'; adapter = 'keenetic_rci'; confidence = 'high';
    signals.push('Keenetic RCI API algılandı');
  } else if (luciProbe?.ok && luciProbe.status < 404 && /luci|openwrt/i.test(`${luciProbe.bodySample} ${luciProbe.title}`)) {
    brandId = 'openwrt'; brand = 'OpenWrt'; adapter = 'openwrt_ubus'; confidence = 'high';
    signals.push('OpenWrt LuCI/uBUS algılandı');
  } else if (openPorts.includes(8291) || /mikrotik|routeros/i.test(haystack)) {
    brandId = 'mikrotik'; brand = 'MikroTik'; adapter = 'mikrotik_rest'; confidence = 'high';
    signals.push('MikroTik RouterOS / Winbox portu (8291) algılandı');
  } else if (/zxhn|Logo_ZTE|logintoken_lua|Frm_Username|h168a|h298a|h3600|f660|f670|getpage\.lua|\bzte\b/i.test(primaryText)) {
    brandId = 'zte'; brand = 'ZTE'; adapter = 'zte_hseries'; confidence = 'high';
    const mm = primaryText.match(/(ZXHN\s*H?\d{3,4}[A-Z]?(?:\s*V\d+(?:\.\d+)?)?|H298A|H168A(?:\s*V[\d.]+)?|H3600[A-Z]*|F660|F670L|H267A)/i);
    if (mm) model = mm[1].trim();
    else if (httpProbe?.title) model = httpProbe.title;
    signals.push('ZTE (Türk Telekom / VDSL-Fiber) arayüzü algılandı');
  } else if (/zyxel|vmg\d{4}|dx3\d{3}|ex3\d{3}|emg\d{4}/i.test(haystack)) {
    brandId = 'zyxel'; brand = 'Zyxel'; adapter = 'zyxel_dal'; confidence = 'high';
    const mm = haystack.match(/(VMG[\w-]+|DX\d{4}[\w-]*|EX\d{4}[\w-]*|EMG[\w-]+)/i);
    if (mm) model = mm[1];
    signals.push('Zyxel imzası algılandı');
  } else if (/huawei|hg255|hg8245|lg8245|eg8145|hg658|echolife/i.test(haystack)) {
    brandId = 'huawei'; brand = 'Huawei'; adapter = 'universal_cdp'; confidence = 'high';
    const mm = haystack.match(/(HG\d{3,4}[\w-]*|LG\d{4}[\w-]*|EG\d{4}[\w-]*|AX3[\w-]*)/i);
    if (mm) model = mm[1];
    signals.push('Huawei imzası algılandı');
  } else if (/tp-link|tplink|archer|td-w\d+|vc220|hc220|ex20v|vx230v|mercusys/i.test(haystack)) {
    brandId = 'tplink'; brand = 'TP-Link'; adapter = 'universal_cdp'; confidence = 'high';
    const mm = haystack.match(/(HC220[\w-]*|VX230[\w-]*|Archer\s*[\w-]+|TD-W[\w-]+|VC220[\w-]*|EX20v|TL-WR[\w-]+)/i);
    if (mm) model = mm[1];
    signals.push('TP-Link imzası algılandı');
  } else if (/asus|asuswrt|dsl-ac|rt-ax|rt-ac/i.test(haystack)) {
    brandId = 'asus'; brand = 'ASUS'; adapter = 'universal_cdp'; confidence = 'high';
    const mm = haystack.match(/(RT-[\w-]+|DSL-[\w-]+|GT-[\w-]+|TUF-[\w-]+)/i);
    if (mm) model = mm[1];
    signals.push('ASUSWRT imzası algılandı');
  } else if (/nokia|alcatel-lucent|g-2425|g-140w/i.test(haystack)) {
    brandId = 'nokia'; brand = 'Nokia'; adapter = 'universal_cdp'; confidence = 'high';
    signals.push('Nokia ONT imzası algılandı');
  } else if (/netmaster|infinity\s*401|cbw-383|ubee/i.test(haystack)) {
    brandId = 'netmaster'; brand = 'Netmaster / Kablonet'; adapter = 'universal_cdp'; confidence = 'high';
    signals.push('Netmaster / Kablonet imzası algılandı');
  } else if (vendor && vendor !== 'Bilinmeyen Üretici' && !vendor.includes('Gizli MAC')) {
    brandId = 'other'; brand = vendor; adapter = 'universal_cdp'; confidence = 'medium';
    signals.push(`MAC OUI üreticisi: ${vendor}`);
  } else if (httpProbe?.title) {
    brandId = 'other'; brand = httpProbe.title.slice(0, 32); adapter = 'universal_cdp'; confidence = 'low';
    signals.push(`Web başlığı: ${httpProbe.title}`);
  } else {
    brandId = 'unknown'; brand = 'Algılanamadı'; adapter = 'universal_cdp'; confidence = 'unknown';
  }

  if (upnp?.found) {
    if (upnp.matchesGateway) {
      signals.push(`UPnP IGD Aktif (${upnp.modelName || upnp.friendlyName || 'Ana Modem'})`);
    } else {
      signals.push(`İkincil Ağ Cihazı / Mesh UPnP: ${upnp.modelName || upnp.friendlyName} (${upnp.host})`);
    }
  }
  if (httpProbe?.ok) signals.push(`Web Arayüzü Erişilebilir (${httpProbe.url})`);

  return {
    brandId,
    brand,
    model: model || gwUpnp?.modelName || httpProbe?.title || '',
    adapter,
    confidence,
    signals,
    needsUserConfirmation: confidence === 'unknown' || confidence === 'low'
  };
}

export async function detectModem() {
  const sys = await getPrimaryInterface();
  let gatewayIp = sys.primary?.gateways?.[0] || '';
  const store = readStore();
  const savedProfile = store.modemProfile || null;

  const upnp = await discoverUpnpGateway(2200, gatewayIp);
  if (!gatewayIp && upnp?.found && upnp.location) {
    try { gatewayIp = new URL(upnp.location).hostname; } catch {}
  }

  if (!gatewayIp) {
    return {
      detectedAt: new Date().toISOString(),
      gatewayIp: '',
      gatewayMac: '',
      confidence: 'unknown',
      needsUserConfirmation: true,
      error: 'Varsayılan ağ geçidi (modem IP) bulunamadı.',
      savedProfile,
      catalog: MODEM_CATALOG
    };
  }

  const [gatewayMac, openPorts, http80, https443, rciProbe, luciProbe] = await Promise.all([
    getGatewayMac(gatewayIp),
    probeHostPorts(gatewayIp, [80, 443, 8080, 22, 23, 53, 8291]),
    probeHttp(`http://${gatewayIp}/`, 2600),
    probeHttp(`https://${gatewayIp}/`, 2600),
    probeHttp(`http://${gatewayIp}/rci/show/version`, 1800),
    probeHttp(`http://${gatewayIp}/cgi-bin/luci`, 1800)
  ]);

  const vendorInfo = lookupVendor(gatewayMac);
  const httpProbe = http80.ok ? http80 : https443.ok ? https443 : null;
  const adminUrl = http80.ok ? `http://${gatewayIp}` : https443.ok ? `https://${gatewayIp}` : `http://${gatewayIp}`;

  const fp = fingerprintModem({
    vendor: vendorInfo.vendor,
    upnp,
    httpProbe,
    openPorts,
    rciProbe,
    luciProbe
  });

  const userConfirmed = savedProfile && savedProfile.gatewayIp === gatewayIp ? savedProfile : null;

  return {
    detectedAt: new Date().toISOString(),
    gatewayIp,
    gatewayMac: gatewayMac || 'Bilinmiyor',
    macVendor: vendorInfo.vendor,
    adminUrl,
    openPorts,
    httpTitle: httpProbe?.title || '',
    httpServer: httpProbe?.server || '',
    upnpFound: Boolean(upnp?.found),
    secondaryRouters: (upnp?.allDevices || []).filter((d) => !d.matchesGateway),
    upnpInfo: upnp?.found
      ? {
          host: upnp.host,
          matchesGateway: upnp.matchesGateway,
          friendlyName: upnp.friendlyName,
          manufacturer: upnp.manufacturer,
          modelName: upnp.modelName,
          modelNumber: upnp.modelNumber
        }
      : null,
    brandId: userConfirmed?.brandId || fp.brandId,
    brand: userConfirmed?.brand || fp.brand,
    model: userConfirmed?.model || fp.model,
    isp: userConfirmed?.isp || '',
    adapter: userConfirmed?.adapter || fp.adapter,
    confidence: userConfirmed ? 'user_confirmed' : fp.confidence,
    needsUserConfirmation: userConfirmed ? false : fp.needsUserConfirmation,
    signals: fp.signals,
    hasSavedCredentials: Boolean(store.modemCredentialsEnc),
    savedProfile: userConfirmed,
    catalog: MODEM_CATALOG
  };
}

export function saveManualModemProfile({ gatewayIp, brandId, brand, model, isp, adminUrl }) {
  const cat = MODEM_CATALOG.find((c) => c.id === brandId);
  const profile = {
    gatewayIp: gatewayIp || '',
    brandId: brandId || 'other',
    brand: brand || cat?.brand || 'Özel Modem',
    model: model || '',
    isp: isp || '',
    adminUrl: adminUrl || (gatewayIp ? `http://${gatewayIp}` : ''),
    adapter: cat?.adapter || 'universal_cdp',
    updatedAt: new Date().toISOString()
  };
  writeStore({ modemProfile: profile });
  return profile;
}
