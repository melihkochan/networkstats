import dgram from 'dgram';
import { isValidIPv4, isValidPort } from '../utils/exec.js';
import { addActionLog } from '../utils/store.js';

const SSDP_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;

function extractTag(xml, tag) {
  const re = new RegExp(`<[^>]*:?${tag}[^>]*>([\\s\\S]*?)</[^>]*:?${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : '';
}

function isCgnatIp(ip) {
  if (!isValidIPv4(ip)) return false;
  const [a, b] = ip.split('.').map(Number);
  if (a === 100 && b >= 64 && b <= 127) return 'CGNAT';
  if (a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)) return 'DOUBLE_NAT';
  return false;
}

/**
 * Send SSDP M-SEARCH to discover UPnP Internet Gateway Devices on the LAN.
 * Prefers `preferredHost` (the default gateway IP) and also returns any secondary UPnP/Mesh routers discovered!
 */
export async function discoverUpnpGateway(timeoutMs = 2600, preferredHost = '') {
  const targets = [
    'urn:schemas-upnp-org:device:InternetGatewayDevice:1',
    'urn:schemas-upnp-org:device:InternetGatewayDevice:2',
    'urn:schemas-upnp-org:service:WANIPConnection:1',
    'urn:schemas-upnp-org:service:WANPPPConnection:1'
  ];

  const locations = new Set();

  await new Promise((resolve) => {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    let closed = false;

    const done = () => {
      if (closed) return;
      closed = true;
      try { socket.close(); } catch {}
      resolve();
    };

    socket.on('error', () => done());
    socket.on('message', (msg) => {
      const text = msg.toString('utf8');
      const locMatch = text.match(/LOCATION:\s*(\S+)/i);
      if (locMatch && locMatch[1]) {
        locations.add(locMatch[1].trim());
      }
    });

    socket.bind(0, () => {
      for (const st of targets) {
        const packet = Buffer.from(
          [
            'M-SEARCH * HTTP/1.1',
            `HOST: ${SSDP_ADDR}:${SSDP_PORT}`,
            'MAN: "ssdp:discover"',
            'MX: 2',
            `ST: ${st}`,
            '',
            ''
          ].join('\r\n')
        );
        try {
          socket.send(packet, 0, packet.length, SSDP_PORT, SSDP_ADDR);
        } catch {}
      }
    });

    setTimeout(done, timeoutMs);
  });

  const discovered = [];
  for (const location of locations) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3000);
      const resp = await fetch(location, { signal: controller.signal });
      clearTimeout(t);
      if (!resp.ok) continue;
      const xml = await resp.text();
      const locHost = new URL(location).hostname;

      const serviceBlocks = xml.match(/<service>[\s\S]*?<\/service>/gi) || [];
      let wanService = null;
      let cifService = null;

      for (const block of serviceBlocks) {
        const serviceType = extractTag(block, 'serviceType');
        const controlURL = extractTag(block, 'controlURL');
        if (!serviceType || !controlURL) continue;
        if (/WANIPConnection|WANPPPConnection/i.test(serviceType) && !wanService) {
          wanService = {
            serviceType,
            controlURL: new URL(controlURL, location).toString()
          };
        }
        if (/WANCommonInterfaceConfig/i.test(serviceType) && !cifService) {
          cifService = {
            serviceType,
            controlURL: new URL(controlURL, location).toString()
          };
        }
      }

      if (wanService || /InternetGatewayDevice/i.test(xml)) {
        discovered.push({
          found: true,
          location,
          host: locHost,
          matchesGateway: Boolean(preferredHost && locHost === preferredHost),
          friendlyName: extractTag(xml, 'friendlyName'),
          manufacturer: extractTag(xml, 'manufacturer'),
          modelName: extractTag(xml, 'modelName'),
          modelNumber: extractTag(xml, 'modelNumber'),
          modelDescription: extractTag(xml, 'modelDescription'),
          serialNumber: extractTag(xml, 'serialNumber'),
          presentationURL: extractTag(xml, 'presentationURL'),
          wanService,
          cifService
        });
      }
    } catch {
      // Ignore unreachable locations
    }
  }

  if (!discovered.length) return { found: false, allDevices: [] };

  // Prefer the device matching the actual default gateway IP!
  discovered.sort((a, b) => (b.matchesGateway ? 1 : 0) - (a.matchesGateway ? 1 : 0));
  const primary = discovered[0];
  return {
    ...primary,
    allDevices: discovered.map((d) => ({
      host: d.host,
      friendlyName: d.friendlyName,
      manufacturer: d.manufacturer,
      modelName: d.modelName,
      matchesGateway: d.matchesGateway
    }))
  };
}

async function soapCall(service, action, params = {}) {
  if (!service?.controlURL || !service?.serviceType) {
    return { ok: false, error: 'UPnP servisi bulunamadı' };
  }
  const argsXml = Object.entries(params)
    .map(([k, v]) => `<${k}>${String(v).replace(/[<>&]/g, '')}</${k}>`)
    .join('');

  const body = `<?xml version="1.0"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body>
    <u:${action} xmlns:u="${service.serviceType}">${argsXml}</u:${action}>
  </s:Body>
</s:Envelope>`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(service.controlURL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'text/xml; charset="utf-8"',
        SOAPAction: `"${service.serviceType}#${action}"`
      },
      body
    });
    clearTimeout(timer);
    const text = await resp.text();
    if (!resp.ok) {
      const errDesc = extractTag(text, 'errorDescription') || `HTTP ${resp.status}`;
      return { ok: false, error: errDesc, status: resp.status, raw: text };
    }
    return { ok: true, xml: text };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function getUpnpSummary(preferredHost = '') {
  const gw = await discoverUpnpGateway(2600, preferredHost);
  if (!gw.found || !gw.wanService) {
    return {
      enabled: false,
      gateway: gw.found ? gw : null,
      secondaryDevices: gw.allDevices || [],
      externalIp: null,
      natType: null,
      status: null,
      uptimeSec: null,
      wanLink: null,
      portMappings: []
    };
  }

  const [extRes, statusRes, linkRes, rxRes, txRes] = await Promise.all([
    soapCall(gw.wanService, 'GetExternalIPAddress'),
    soapCall(gw.wanService, 'GetStatusInfo'),
    gw.cifService ? soapCall(gw.cifService, 'GetCommonLinkProperties') : Promise.resolve({ ok: false }),
    gw.cifService ? soapCall(gw.cifService, 'GetTotalBytesReceived') : Promise.resolve({ ok: false }),
    gw.cifService ? soapCall(gw.cifService, 'GetTotalBytesSent') : Promise.resolve({ ok: false })
  ]);

  const rawExtIp = extRes.ok ? extractTag(extRes.xml, 'NewExternalIPAddress') : null;
  const externalIp = rawExtIp && rawExtIp !== '0.0.0.0' ? rawExtIp : null;
  const natType = externalIp ? isCgnatIp(externalIp) || 'PUBLIC' : null;
  const connStatus = statusRes.ok ? extractTag(statusRes.xml, 'NewConnectionStatus') : null;
  const uptimeSec = statusRes.ok ? parseInt(extractTag(statusRes.xml, 'NewUptime'), 10) || null : null;

  const wanLink = linkRes.ok
    ? {
        accessType: extractTag(linkRes.xml, 'NewWANAccessType'),
        upstreamMaxMbps: Math.round((parseInt(extractTag(linkRes.xml, 'NewLayer1UpstreamMaxBitRate'), 10) || 0) / 1_000_000 * 10) / 10,
        downstreamMaxMbps: Math.round((parseInt(extractTag(linkRes.xml, 'NewLayer1DownstreamMaxBitRate'), 10) || 0) / 1_000_000 * 10) / 10,
        physicalStatus: extractTag(linkRes.xml, 'NewPhysicalLinkStatus'),
        totalBytesReceived: rxRes.ok ? parseInt(extractTag(rxRes.xml, 'NewTotalBytesReceived'), 10) || null : null,
        totalBytesSent: txRes.ok ? parseInt(extractTag(txRes.xml, 'NewTotalBytesSent'), 10) || null : null
      }
    : null;

  const portMappings = [];
  for (let i = 0; i < 64; i++) {
    const r = await soapCall(gw.wanService, 'GetGenericPortMappingEntry', { NewPortMappingIndex: i });
    if (!r.ok) break;
    portMappings.push({
      index: i,
      remoteHost: extractTag(r.xml, 'NewRemoteHost'),
      externalPort: parseInt(extractTag(r.xml, 'NewExternalPort'), 10),
      protocol: extractTag(r.xml, 'NewProtocol'),
      internalPort: parseInt(extractTag(r.xml, 'NewInternalPort'), 10),
      internalClient: extractTag(r.xml, 'NewInternalClient'),
      enabled: extractTag(r.xml, 'NewEnabled') === '1',
      description: extractTag(r.xml, 'NewPortMappingDescription'),
      leaseDuration: parseInt(extractTag(r.xml, 'NewLeaseDuration'), 10) || 0
    });
  }

  return {
    enabled: true,
    gateway: {
      host: gw.host,
      matchesGateway: gw.matchesGateway,
      friendlyName: gw.friendlyName,
      manufacturer: gw.manufacturer,
      modelName: gw.modelName,
      modelNumber: gw.modelNumber,
      presentationURL: gw.presentationURL,
      serviceType: gw.wanService.serviceType
    },
    secondaryDevices: gw.allDevices || [],
    externalIp,
    natType,
    status: connStatus,
    uptimeSec,
    wanLink,
    portMappings
  };
}

export async function addUpnpPortMapping({ externalPort, internalPort, internalClient, protocol = 'TCP', description = 'NetPulse KOCHAN', leaseDuration = 0, preferredHost = '' }) {
  if (!isValidPort(externalPort) || !isValidPort(internalPort || externalPort)) {
    return { ok: false, error: 'Geçersiz port numarası (1-65535 arası olmalı).' };
  }
  if (!isValidIPv4(internalClient)) {
    return { ok: false, error: 'Geçersiz yerel IP adresi.' };
  }
  const proto = String(protocol).toUpperCase() === 'UDP' ? 'UDP' : 'TCP';

  const gw = await discoverUpnpGateway(2600, preferredHost);
  if (!gw.found || !gw.wanService) {
    return {
      ok: false,
      error: 'Modemde UPnP IGD servisi kapalı veya bulunamadı. Modem arayüzünden UPnP özelliğini açabilir veya manuel port yönlendirme ekleyebilirsiniz.'
    };
  }

  const res = await soapCall(gw.wanService, 'AddPortMapping', {
    NewRemoteHost: '',
    NewExternalPort: Number(externalPort),
    NewProtocol: proto,
    NewInternalPort: Number(internalPort || externalPort),
    NewInternalClient: internalClient.trim(),
    NewEnabled: 1,
    NewPortMappingDescription: String(description || 'NetPulse KOCHAN').slice(0, 48),
    NewLeaseDuration: Number(leaseDuration) || 0
  });

  addActionLog(
    `UPnP Port Açma (${proto} ${externalPort} -> ${internalClient}:${internalPort || externalPort})`,
    res.ok ? 'success' : 'error',
    res.ok ? description : res.error
  );

  return res.ok
    ? { ok: true, message: `${proto} ${externalPort} portu ${internalClient} cihazına başarıyla yönlendirildi.` }
    : { ok: false, error: `Modem UPnP isteğini reddetti: ${res.error}` };
}

export async function deleteUpnpPortMapping({ externalPort, protocol = 'TCP', preferredHost = '' }) {
  if (!isValidPort(externalPort)) {
    return { ok: false, error: 'Geçersiz port numarası.' };
  }
  const proto = String(protocol).toUpperCase() === 'UDP' ? 'UDP' : 'TCP';
  const gw = await discoverUpnpGateway(2600, preferredHost);
  if (!gw.found || !gw.wanService) {
    return { ok: false, error: 'UPnP servisi bulunamadı.' };
  }

  const res = await soapCall(gw.wanService, 'DeletePortMapping', {
    NewRemoteHost: '',
    NewExternalPort: Number(externalPort),
    NewProtocol: proto
  });

  addActionLog(`UPnP Port Kapatma (${proto} ${externalPort})`, res.ok ? 'success' : 'error', res.error || '');
  return res.ok
    ? { ok: true, message: `${proto} ${externalPort} port yönlendirmesi kaldırıldı.` }
    : { ok: false, error: `Port silinemedi: ${res.error}` };
}
