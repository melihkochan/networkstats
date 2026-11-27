import { runCmdUtf8 } from '../utils/exec.js';
import { lookupVendor, normalizeMac } from '../utils/oui.js';

function matchField(line, keys) {
  const idx = line.indexOf(':');
  if (idx === -1) return null;
  const label = line.slice(0, idx).trim().toLowerCase();
  const value = line.slice(idx + 1).trim();
  for (const k of keys) {
    if (label === k || label.startsWith(k)) return value;
  }
  return null;
}

function channelToBand(channel) {
  const ch = Number(channel);
  if (!ch || Number.isNaN(ch)) return '2.4 GHz';
  if (ch >= 1 && ch <= 14) return '2.4 GHz';
  if (ch >= 32 && ch <= 177) return '5 GHz';
  return '6 GHz';
}

function signalPercentToDbm(pct) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  return Math.round(p / 2 - 100);
}

/**
 * Parse `netsh wlan show interfaces` supporting both Turkish (tr-TR) and English (en-US) Windows.
 */
function parseInterfacesOutput(raw) {
  const interfaces = [];
  let cur = null;

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const name = matchField(line, ['name', 'ad']);
    if (name !== null && !line.toLowerCase().includes('profile') && !line.toLowerCase().includes('profil') && !line.toLowerCase().includes('hosted')) {
      if (cur) interfaces.push(cur);
      cur = {
        name,
        description: '',
        mac: '',
        state: 'disconnected',
        ssid: '',
        bssid: '',
        radioType: '',
        band: '',
        authentication: '',
        cipher: '',
        channel: 0,
        receiveRateMbps: 0,
        transmitRateMbps: 0,
        signalPercent: 0,
        rssiDbm: -100,
        profile: ''
      };
      continue;
    }

    if (!cur) continue;

    let v;
    if ((v = matchField(line, ['description', 'açıklama'])) !== null) cur.description = v;
    else if ((v = matchField(line, ['physical address', 'fiziksel adres'])) !== null) cur.mac = normalizeMac(v);
    else if ((v = matchField(line, ['state', 'durum'])) !== null) {
      cur.stateRaw = v;
      cur.state = /connected|bağlı|bağlandı/i.test(v) && !/disconnect|kesil|değil/i.test(v) ? 'connected' : 'disconnected';
    }
    else if ((v = matchField(line, ['ssid'])) !== null && !line.toLowerCase().startsWith('bssid')) cur.ssid = v;
    else if ((v = matchField(line, ['bssid', 'ap bssid'])) !== null) cur.bssid = normalizeMac(v);
    else if ((v = matchField(line, ['radio type', 'radyo türü'])) !== null) cur.radioType = v;
    else if ((v = matchField(line, ['band', 'bant'])) !== null) cur.band = v;
    else if ((v = matchField(line, ['authentication', 'kimlik doğrulama'])) !== null) cur.authentication = v;
    else if ((v = matchField(line, ['cipher', 'şifre'])) !== null) cur.cipher = v;
    else if ((v = matchField(line, ['channel', 'kanal'])) !== null) cur.channel = parseInt(v, 10) || 0;
    else if ((v = matchField(line, ['receive rate', 'alma hızı'])) !== null) cur.receiveRateMbps = parseFloat(v.replace(',', '.')) || 0;
    else if ((v = matchField(line, ['transmit rate', 'iletme hızı', 'aktarım hızı'])) !== null) cur.transmitRateMbps = parseFloat(v.replace(',', '.')) || 0;
    else if ((v = matchField(line, ['signal', 'sinyal'])) !== null) {
      cur.signalPercent = parseInt(v, 10) || 0;
      cur.rssiDbm = signalPercentToDbm(cur.signalPercent);
    }
    else if ((v = matchField(line, ['profile', 'profil'])) !== null) cur.profile = v;
  }

  if (cur) interfaces.push(cur);
  for (const iface of interfaces) {
    if (!iface.band && iface.channel) {
      iface.band = channelToBand(iface.channel);
    }
  }
  return interfaces;
}

/**
 * Parse `netsh wlan show networks mode=bssid` supporting both TR and EN Windows.
 */
function parseNetworksOutput(raw, connectedBssid = '') {
  const bssids = [];
  let currentSsid = '';
  let currentAuth = '';
  let currentEnc = '';
  let currentBssid = null;

  const pushBssid = () => {
    if (!currentBssid) return;
    const band = currentBssid.band || channelToBand(currentBssid.channel);
    const vendorInfo = lookupVendor(currentBssid.bssid);
    bssids.push({
      ...currentBssid,
      ssid: currentSsid || '(Gizli Ağ)',
      authentication: currentAuth,
      encryption: currentEnc,
      band,
      rssiDbm: signalPercentToDbm(currentBssid.signalPercent),
      vendor: vendorInfo.vendor,
      isConnected: connectedBssid && normalizeMac(connectedBssid) === currentBssid.bssid
    });
    currentBssid = null;
  };

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    // SSID 1 : MyWifi
    const ssidMatch = line.match(/^SSID\s+\d+\s*:\s*(.*)$/i);
    if (ssidMatch) {
      pushBssid();
      currentSsid = ssidMatch[1].trim();
      currentAuth = '';
      currentEnc = '';
      continue;
    }

    const bssidMatch = line.match(/^BSSID\s+\d+\s*:\s*([0-9a-fA-F:\-]+)/i);
    if (bssidMatch) {
      pushBssid();
      currentBssid = {
        bssid: normalizeMac(bssidMatch[1]),
        signalPercent: 0,
        radioType: '',
        band: '',
        channel: 0
      };
      continue;
    }

    let v;
    if (!currentBssid) {
      if ((v = matchField(line, ['authentication', 'kimlik doğrulama'])) !== null) currentAuth = v;
      else if ((v = matchField(line, ['encryption', 'şifreleme'])) !== null) currentEnc = v;
    } else {
      if ((v = matchField(line, ['signal', 'sinyal'])) !== null) currentBssid.signalPercent = parseInt(v, 10) || 0;
      else if ((v = matchField(line, ['radio type', 'radyo türü'])) !== null) currentBssid.radioType = v;
      else if ((v = matchField(line, ['band', 'bant'])) !== null) currentBssid.band = v;
      else if ((v = matchField(line, ['channel', 'kanal'])) !== null) currentBssid.channel = parseInt(v, 10) || 0;
    }
  }
  pushBssid();
  return bssids;
}

/**
 * Compute channel congestion scores for 2.4 GHz (accounting for adjacent channel overlap!) and 5 GHz.
 */
function analyzeChannels(bssids, currentInterface) {
  const myBssid = currentInterface?.bssid || '';
  const neighbors = bssids.filter((b) => b.bssid !== myBssid);

  // 2.4 GHz channels 1..13
  const channels24 = [];
  for (let ch = 1; ch <= 13; ch++) {
    let directCount = 0;
    let overlapCount = 0;
    let interferenceScore = 0;

    for (const ap of neighbors) {
      if (ap.band !== '2.4 GHz' || !ap.channel) continue;
      const dist = Math.abs(ap.channel - ch);
      const strengthWeight = Math.max(0.15, (ap.signalPercent || 20) / 100);
      if (dist === 0) {
        directCount++;
        interferenceScore += 30 * strengthWeight;
      } else if (dist <= 3) {
        // Adjacent-channel interference in 2.4GHz is actually WORSE than co-channel CSMA!
        overlapCount++;
        const factor = dist === 1 ? 0.9 : dist === 2 ? 0.65 : 0.35;
        interferenceScore += 35 * factor * strengthWeight;
      }
    }

    channels24.push({
      channel: ch,
      recommendedStandard: ch === 1 || ch === 6 || ch === 11,
      directCount,
      overlapCount,
      interferenceScore: Math.min(100, Math.round(interferenceScore)),
      isCurrent: currentInterface?.band?.includes('2.4') && currentInterface?.channel === ch
    });
  }

  // Pick best 2.4 GHz among standard non-overlapping channels 1, 6, 11
  const standard24 = channels24.filter((c) => c.recommendedStandard);
  standard24.sort((a, b) => a.interferenceScore - b.interferenceScore || a.directCount - b.directCount);
  const best24 = standard24[0] || { channel: 1, interferenceScore: 0 };

  // 5 GHz standard channels (Non-DFS: 36,40,44,48 and 149,153,157,161; DFS: 52..144)
  const list5 = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157, 161, 165];
  const channels5 = list5.map((ch) => {
    const isDfs = ch >= 52 && ch <= 144;
    let directCount = 0;
    let interferenceScore = 0;

    for (const ap of neighbors) {
      if (ap.band !== '5 GHz' || !ap.channel) continue;
      const dist = Math.abs(ap.channel - ch);
      const strengthWeight = Math.max(0.15, (ap.signalPercent || 20) / 100);
      if (dist === 0) {
        directCount++;
        interferenceScore += 32 * strengthWeight;
      } else if (dist <= 4) {
        // 40/80 MHz channel bonding overlap
        interferenceScore += 14 * strengthWeight;
      }
    }

    return {
      channel: ch,
      isDfs,
      directCount,
      interferenceScore: Math.min(100, Math.round(interferenceScore)),
      isCurrent: currentInterface?.band?.includes('5') && currentInterface?.channel === ch
    };
  });

  // Prefer non-DFS channels in 5 GHz (36, 40, 44, 48, 149, 153, 157, 161) unless heavily congested
  const nonDfs5 = channels5.filter((c) => !c.isDfs);
  nonDfs5.sort((a, b) => a.interferenceScore - b.interferenceScore || a.directCount - b.directCount);
  const best5 = nonDfs5[0] || channels5[0];

  // Check if user is on 2.4 GHz and same SSID (or router) also broadcasts 5 GHz
  const currentCh = currentInterface?.channel || 0;
  const currentBand = currentInterface?.band || '';
  const current24Stat = channels24.find((c) => c.channel === currentCh);
  const current5Stat = channels5.find((c) => c.channel === currentCh);
  const currentCongestion = currentBand.includes('5')
    ? (current5Stat?.interferenceScore ?? 0)
    : (current24Stat?.interferenceScore ?? 0);

  const has5GhzSibling = Boolean(
    currentInterface?.ssid &&
    bssids.some((b) =>
      b.band === '5 GHz' &&
      b.ssid &&
      (b.ssid === currentInterface.ssid ||
        b.ssid.toLowerCase().replace(/[-_\s]*(5g|5ghz|2\.4g|24g)/gi, '') ===
          currentInterface.ssid.toLowerCase().replace(/[-_\s]*(5g|5ghz|2\.4g|24g)/gi, ''))
    )
  );

  let recommendation = null;
  if (currentInterface?.state === 'connected') {
    if (currentBand.includes('2.4')) {
      if (has5GhzSibling) {
        recommendation = {
          severity: 'high',
          title: '5 GHz Bandına Geçiş Önerisi',
          summary: `Şu an 2.4 GHz (Kanal ${currentCh}, yoğunluk %${currentCongestion}) üzerindesiniz ancak modeminizin 5 GHz ağı da yayında. 5 GHz Kanal ${best5.channel} çok daha temiz (%${best5.interferenceScore} yoğunluk) ve 2 kata kadar daha yüksek hız / düşük ping sağlar.`,
          targetBand: '5 GHz',
          targetChannel: best5.channel,
          currentChannel: currentCh,
          currentCongestion,
          targetCongestion: best5.interferenceScore
        };
      } else if (currentCh !== best24.channel && currentCongestion - best24.interferenceScore >= 15) {
        recommendation = {
          severity: 'high',
          title: `2.4 GHz Kanal ${best24.channel}'e Geçin`,
          summary: `Mevcut Kanal ${currentCh} yoğun çakışma altında (%${currentCongestion} parazit). En temiz standart kanal olan Kanal ${best24.channel} (%${best24.interferenceScore} yoğunluk) belirgin hız ve kararlılık artışı sağlar.`,
          targetBand: '2.4 GHz',
          targetChannel: best24.channel,
          currentChannel: currentCh,
          currentCongestion,
          targetCongestion: best24.interferenceScore
        };
      } else {
        recommendation = {
          severity: 'good',
          title: `Kanal ${currentCh} Makul Durumda`,
          summary: `2.4 GHz bandında Kanal ${currentCh} şu an iyi bir konumda (yoğunluk %${currentCongestion}). Yine de mümkünse 5 GHz kullanımı önerilir.`,
          targetBand: '2.4 GHz',
          targetChannel: best24.channel,
          currentChannel: currentCh,
          currentCongestion,
          targetCongestion: best24.interferenceScore
        };
      }
    } else if (currentBand.includes('5')) {
      if (currentCh !== best5.channel && currentCongestion - best5.interferenceScore >= 15) {
        recommendation = {
          severity: 'medium',
          title: `5 GHz Kanal ${best5.channel}'e Geçin`,
          summary: `Mevcut 5 GHz Kanal ${currentCh} üzerinde %${currentCongestion} yoğunluk var. Kanal ${best5.channel} (%${best5.interferenceScore}) daha boş.`,
          targetBand: '5 GHz',
          targetChannel: best5.channel,
          currentChannel: currentCh,
          currentCongestion,
          targetCongestion: best5.interferenceScore
        };
      } else {
        recommendation = {
          severity: 'good',
          title: `5 GHz Kanal ${currentCh} Optimum`,
          summary: `5 GHz bandında düşük parazitli (%${currentCongestion}) iyi bir kanaldasınız.`,
          targetBand: '5 GHz',
          targetChannel: best5.channel,
          currentChannel: currentCh,
          currentCongestion,
          targetCongestion: best5.interferenceScore
        };
      }
    }
  }

  return {
    channels24,
    channels5,
    best24,
    best5,
    currentCongestion,
    has5GhzSibling,
    neighborCount24: neighbors.filter((b) => b.band === '2.4 GHz').length,
    neighborCount5: neighbors.filter((b) => b.band === '5 GHz').length,
    recommendation
  };
}

export async function scanWifi() {
  const [ifaceRes, netRes, drvRes] = await Promise.all([
    runCmdUtf8('netsh wlan show interfaces', 10000),
    runCmdUtf8('netsh wlan show networks mode=bssid', 12000),
    runCmdUtf8('netsh wlan show drivers', 8000)
  ]);

  const noWifiService =
    /wireless autoconfig|wlansvc|kablosuz arabirim yok|no wireless interface/i.test(
      `${ifaceRes.stdout} ${ifaceRes.stderr}`
    );

  const interfaces = parseInterfacesOutput(ifaceRes.stdout || '');
  const active = interfaces.find((i) => i.state === 'connected') || interfaces[0] || null;
  const bssids = parseNetworksOutput(netRes.stdout || '', active?.bssid || '');

  // Sort neighbors by strongest signal first
  bssids.sort((a, b) => (b.isConnected ? 1 : 0) - (a.isConnected ? 1 : 0) || b.signalPercent - a.signalPercent);

  const analysis = analyzeChannels(bssids, active);

  // Extract supported radio types from drivers output
  let supportedRadios = [];
  const radioLine = (drvRes.stdout || '')
    .split(/\r?\n/)
    .find((l) => /radio types supported|desteklenen radyo türleri/i.test(l));
  if (radioLine) {
    const idx = radioLine.indexOf(':');
    if (idx !== -1) {
      supportedRadios = radioLine.slice(idx + 1).trim().split(/\s+/).filter(Boolean);
    }
  }

  return {
    scannedAt: new Date().toISOString(),
    available: !noWifiService && (interfaces.length > 0 || bssids.length > 0),
    connected: active?.state === 'connected',
    activeInterface: active,
    interfaces,
    supportedRadios,
    wifiGeneration: supportedRadios.some((r) => /802\.11be/i.test(r))
      ? 'Wi-Fi 7 (802.11be)'
      : supportedRadios.some((r) => /802\.11ax/i.test(r))
      ? 'Wi-Fi 6 / 6E (802.11ax)'
      : supportedRadios.some((r) => /802\.11ac/i.test(r))
      ? 'Wi-Fi 5 (802.11ac)'
      : supportedRadios.length
      ? 'Wi-Fi 4 (802.11n)'
      : active?.radioType || 'Bilinmiyor',
    networks: bssids,
    analysis
  };
}
