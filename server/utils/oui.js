/**
 * Comprehensive local MAC OUI -> Manufacturer & Device Category lookup table.
 * Focused heavily on routers/modems (especially Turkish ISPs + global brands), phones, PCs, TVs, consoles & IoT.
 */

const OUI_DB = {
  // === ROUTERS & MODEMS ===
  '50:C7:BF': ['TP-Link', 'router'], 'B0:4E:26': ['TP-Link', 'router'], 'EC:08:6B': ['TP-Link', 'router'],
  'F4:F2:6D': ['TP-Link', 'router'], 'C0:25:E9': ['TP-Link', 'router'], 'D8:0D:17': ['TP-Link', 'router'],
  '54:AF:97': ['TP-Link', 'router'], '98:DA:C4': ['TP-Link', 'router'], '14:CC:20': ['TP-Link', 'router'],
  '60:E3:27': ['TP-Link', 'router'], 'A4:2B:B0': ['TP-Link', 'router'], '74:DA:88': ['TP-Link', 'router'],
  'AC:84:C6': ['TP-Link', 'router'], '3C:84:6A': ['TP-Link', 'router'], 'C0:06:C3': ['TP-Link', 'router'],
  'E8:48:B8': ['TP-Link', 'router'], '1C:3B:F3': ['TP-Link', 'router'], '34:60:F9': ['TP-Link', 'router'],
  '78:8C:B5': ['TP-Link', 'router'], 'A8:42:A1': ['TP-Link', 'router'], '5C:A6:E6': ['TP-Link', 'router'],
  '98:00:6A': ['TP-Link', 'router'], '6C:5A:B0': ['TP-Link', 'router'], 'E4:C3:2A': ['TP-Link', 'router'],

  // Keenetic / ZyXEL
  '50:FF:20': ['Keenetic', 'router'], 'E8:37:7A': ['Keenetic', 'router'], '28:28:5D': ['Keenetic', 'router'],
  '52:FF:20': ['Keenetic', 'router'],
  '00:13:49': ['Zyxel', 'router'], '00:19:CB': ['Zyxel', 'router'], '00:23:F8': ['Zyxel', 'router'],
  '40:4A:03': ['Zyxel', 'router'], '5C:F4:AB': ['Zyxel', 'router'], '98:0D:67': ['Zyxel', 'router'],
  'B0:B2:DC': ['Zyxel', 'router'], 'CC:5D:4E': ['Zyxel', 'router'], 'E4:18:6B': ['Zyxel', 'router'],
  'EC:43:F6': ['Zyxel', 'router'], 'FC:F5:28': ['Zyxel', 'router'], '70:F1:A1': ['Zyxel', 'router'],
  '50:67:F0': ['Zyxel', 'router'], 'D8:EC:E5': ['Zyxel', 'router'], '60:31:97': ['Zyxel', 'router'],

  // ZTE (Türk Telekom, Superonline, TurkNet)
  '00:1E:73': ['ZTE', 'router'], '00:22:93': ['ZTE', 'router'], '00:25:12': ['ZTE', 'router'],
  '20:89:86': ['ZTE', 'router'], '34:4B:50': ['ZTE', 'router'], '48:28:2F': ['ZTE', 'router'],
  '54:22:F8': ['ZTE', 'router'], '68:1A:B2': ['ZTE', 'router'], '74:A7:8E': ['ZTE', 'router'],
  '84:74:2A': ['ZTE', 'router'], '9C:D2:4B': ['ZTE', 'router'], 'B4:98:42': ['ZTE', 'router'],
  'C8:64:C7': ['ZTE', 'router'], 'CC:7B:35': ['ZTE', 'router'], 'D0:15:4A': ['ZTE', 'router'],
  'D4:37:D7': ['ZTE', 'router'], 'DC:02:8E': ['ZTE', 'router'], 'E0:C3:F3': ['ZTE', 'router'],
  'EC:8A:4C': ['ZTE', 'router'], 'F4:B8:A7': ['ZTE', 'router'], 'F8:DF:A8': ['ZTE', 'router'],
  '08:18:1A': ['ZTE', 'router'], '14:60:80': ['ZTE', 'router'], '2C:95:7F': ['ZTE', 'router'],

  // Huawei (Superonline Fiber/DSL & Phones)
  '00:E0:FC': ['Huawei', 'router'], '04:F9:38': ['Huawei', 'router'], '0C:37:DC': ['Huawei', 'router'],
  '10:47:80': ['Huawei', 'router'], '14:B9:68': ['Huawei', 'router'], '20:F3:A3': ['Huawei', 'router'],
  '24:09:95': ['Huawei', 'router'], '28:6E:D4': ['Huawei', 'router'], '30:87:30': ['Huawei', 'router'],
  '34:CD:BE': ['Huawei', 'router'], '48:46:FB': ['Huawei', 'router'], '4C:8B:EF': ['Huawei', 'router'],
  '54:89:98': ['Huawei', 'router'], '60:DE:44': ['Huawei', 'router'], '70:72:3C': ['Huawei', 'router'],
  '80:B6:86': ['Huawei', 'router'], '88:CE:FA': ['Huawei', 'router'], '9C:28:EF': ['Huawei', 'router'],
  'AC:E2:15': ['Huawei', 'router'], 'BC:76:70': ['Huawei', 'router'], 'C8:D1:5E': ['Huawei', 'router'],
  'D4:6A:A8': ['Huawei', 'router'], 'E0:24:7F': ['Huawei', 'router'], 'F4:C7:14': ['Huawei', 'router'],
  '48:AD:08': ['Huawei', 'router'], '84:A8:E4': ['Huawei', 'router'], 'B4:CD:27': ['Huawei', 'router'],

  // Asus
  '04:D4:C4': ['ASUS', 'router'], '08:60:6E': ['ASUS', 'router'], '10:7B:44': ['ASUS', 'router'],
  '1C:87:2C': ['ASUS', 'router'], '2C:4D:54': ['ASUS', 'router'], '30:85:A9': ['ASUS', 'router'],
  '38:D5:47': ['ASUS', 'router'], '40:B0:76': ['ASUS', 'router'], '50:46:5D': ['ASUS', 'router'],
  '60:45:CB': ['ASUS', 'router'], '70:4D:7B': ['ASUS', 'router'], '88:D7:F6': ['ASUS', 'router'],
  'AC:9E:17': ['ASUS', 'router'], 'B0:6E:BF': ['ASUS', 'router'], 'D4:5D:64': ['ASUS', 'router'],
  'F0:2F:74': ['ASUS', 'router'], 'FC:34:97': ['ASUS', 'router'], '04:42:1A': ['ASUS', 'router'],

  // MikroTik, Ubiquiti, Netgear, Tenda, D-Link, Nokia, Tilgin, Technicolor, AVM, Mercusys
  '00:0C:42': ['MikroTik', 'router'], '4C:5E:0C': ['MikroTik', 'router'], '6C:3B:6B': ['MikroTik', 'router'],
  '74:4D:28': ['MikroTik', 'router'], 'B8:69:F4': ['MikroTik', 'router'], 'C4:AD:34': ['MikroTik', 'router'],
  'CC:2D:E0': ['MikroTik', 'router'], 'D4:CA:6D': ['MikroTik', 'router'], 'E4:8D:8C': ['MikroTik', 'router'],
  '04:18:D6': ['Ubiquiti', 'router'], '18:E8:29': ['Ubiquiti', 'router'], '24:5A:4C': ['Ubiquiti', 'router'],
  '44:D9:E7': ['Ubiquiti', 'router'], '68:D7:9A': ['Ubiquiti', 'router'], '74:83:C2': ['Ubiquiti', 'router'],
  '78:8A:20': ['Ubiquiti', 'router'], '80:2A:A8': ['Ubiquiti', 'router'], 'B4:FB:E4': ['Ubiquiti', 'router'],
  'F0:9F:C2': ['Ubiquiti', 'router'], 'FC:EC:DA': ['Ubiquiti', 'router'],
  '00:14:6C': ['Netgear', 'router'], '20:4E:7F': ['Netgear', 'router'], '28:C6:8E': ['Netgear', 'router'],
  '44:94:FC': ['Netgear', 'router'], '84:1B:5E': ['Netgear', 'router'], 'A0:04:60': ['Netgear', 'router'],
  'C0:3F:0E': ['Netgear', 'router'], 'E0:46:9A': ['Netgear', 'router'],
  'C8:3A:35': ['Tenda', 'router'], 'D8:32:14': ['Tenda', 'router'], '04:95:E6': ['Tenda', 'router'],
  '50:0F:F5': ['Tenda', 'router'], 'E8:65:D4': ['Tenda', 'router'],
  '00:1B:11': ['D-Link', 'router'], '1C:7E:E5': ['D-Link', 'router'], '34:08:04': ['D-Link', 'router'],
  '90:94:E4': ['D-Link', 'router'], 'C8:BE:19': ['D-Link', 'router'],
  '00:19:9D': ['Nokia', 'router'], '38:A6:59': ['Nokia', 'router'], '78:32:1B': ['Nokia', 'router'],
  '00:01:38': ['Tilgin', 'router'], '00:1F:F3': ['Apple', 'phone'],
  '10:13:31': ['Technicolor', 'router'], '44:32:C8': ['Technicolor', 'router'], '88:F7:C7': ['Technicolor', 'router'],
  '00:04:0E': ['AVM FritzBox', 'router'], '34:31:C4': ['AVM FritzBox', 'router'], 'C8:0E:14': ['AVM FritzBox', 'router'],
  'B0:95:75': ['TP-Link / Mercusys', 'router'], '98:48:27': ['TP-Link', 'router'],
  '00:1D:AA': ['DrayTek', 'router'], '00:50:7F': ['DrayTek', 'router'],
  '00:24:D4': ['AirTies', 'router'], '18:28:61': ['AirTies', 'router'], '88:41:FC': ['AirTies', 'router'],
  '40:0D:10': ['Netmaster / CB', 'router'], '00:1E:46': ['Netmaster', 'router'],
  '00:26:5A': ['D-Link', 'router'], 'E0:B9:E5': ['Technicolor', 'router'],

  // === PHONES & TABLETS ===
  '00:03:93': ['Apple', 'phone'], '00:1B:63': ['Apple', 'phone'], '04:0C:CE': ['Apple', 'phone'],
  '14:10:9F': ['Apple', 'phone'], '20:C9:D0': ['Apple', 'phone'], '28:CF:DA': ['Apple', 'phone'],
  '3C:15:C2': ['Apple', 'phone'], '40:A6:D9': ['Apple', 'phone'], '54:26:96': ['Apple', 'phone'],
  '60:03:08': ['Apple', 'phone'], '68:96:7B': ['Apple', 'phone'], '70:56:81': ['Apple', 'phone'],
  '78:31:C1': ['Apple', 'phone'], '80:E6:50': ['Apple', 'phone'], '88:66:5A': ['Apple', 'phone'],
  '90:72:40': ['Apple', 'phone'], '98:01:A7': ['Apple', 'phone'], 'A4:83:E7': ['Apple', 'phone'],
  'AC:BC:32': ['Apple', 'phone'], 'B8:E8:56': ['Apple', 'phone'], 'C8:2A:14': ['Apple', 'phone'],
  'D0:A6:37': ['Apple', 'phone'], 'DC:2B:2A': ['Apple', 'phone'], 'E4:CE:8F': ['Apple', 'phone'],
  'F0:18:98': ['Apple', 'phone'], 'F4:5C:89': ['Apple', 'phone'], 'FC:E9:98': ['Apple', 'phone'],

  '00:12:FB': ['Samsung', 'phone'], '00:16:32': ['Samsung', 'phone'], '08:D4:2B': ['Samsung', 'phone'],
  '14:49:E0': ['Samsung', 'phone'], '24:4B:03': ['Samsung', 'phone'], '34:23:BA': ['Samsung', 'phone'],
  '40:0E:85': ['Samsung', 'phone'], '50:CC:F8': ['Samsung', 'phone'], '5C:0A:5B': ['Samsung', 'phone'],
  '68:48:98': ['Samsung', 'phone'], '78:47:1D': ['Samsung', 'phone'], '84:25:DB': ['Samsung', 'phone'],
  '94:35:0A': ['Samsung', 'phone'], 'A0:82:1F': ['Samsung', 'phone'], 'B4:79:A7': ['Samsung', 'phone'],
  'C4:73:1E': ['Samsung', 'phone'], 'D0:22:BE': ['Samsung', 'phone'], 'E4:58:E7': ['Samsung', 'phone'],
  'F4:42:8F': ['Samsung', 'phone'], 'FC:A1:3E': ['Samsung', 'phone'],

  '0C:1D:AF': ['Xiaomi', 'phone'], '14:F6:5A': ['Xiaomi', 'phone'], '28:6C:07': ['Xiaomi', 'phone'],
  '34:CE:00': ['Xiaomi', 'phone'], '38:A4:ED': ['Xiaomi', 'phone'], '50:8F:4C': ['Xiaomi', 'phone'],
  '58:44:98': ['Xiaomi', 'phone'], '64:09:80': ['Xiaomi', 'phone'], '64:CC:2E': ['Xiaomi', 'phone'],
  '74:23:44': ['Xiaomi', 'phone'], '78:11:DC': ['Xiaomi', 'phone'], '8C:BE:BE': ['Xiaomi', 'phone'],
  '98:FA:E3': ['Xiaomi', 'phone'], 'AC:C1:EE': ['Xiaomi', 'phone'], 'B0:E2:35': ['Xiaomi', 'phone'],
  'C4:0B:CB': ['Xiaomi', 'phone'], 'D4:97:0B': ['Xiaomi', 'phone'], 'F0:B4:29': ['Xiaomi', 'phone'],
  'F8:A4:5F': ['Xiaomi', 'phone'], '04:CF:8C': ['Xiaomi', 'iot'],

  'A4:50:46': ['Xiaomi', 'phone'], '2C:59:8A': ['OPPO', 'phone'], '94:D0:29': ['OPPO', 'phone'],
  'C0:9F:05': ['OPPO', 'phone'], 'AC:37:43': ['HTC', 'phone'], '48:D7:05': ['Apple', 'phone'],

  // === PCs, NICs & CHIPSETS ===
  '00:1B:21': ['Intel', 'pc'], '00:21:6A': ['Intel', 'pc'], '18:5E:0F': ['Intel', 'pc'],
  '28:D2:44': ['Lenovo / Intel', 'pc'], '34:02:86': ['Intel', 'pc'], '3C:A9:F4': ['Intel', 'pc'],
  '48:51:B7': ['Intel', 'pc'], '5C:C5:D4': ['Intel', 'pc'], '68:05:CA': ['Intel', 'pc'],
  '7C:B2:7D': ['Intel', 'pc'], '80:86:F2': ['Intel', 'pc'], '8C:C6:81': ['Intel', 'pc'],
  '94:65:9C': ['Intel', 'pc'], 'A4:34:D9': ['Intel', 'pc'], 'B4:B6:76': ['Intel', 'pc'],
  'C8:F7:50': ['Intel', 'pc'], 'D4:3B:04': ['Intel', 'pc'], 'E0:94:67': ['Intel', 'pc'],
  'F4:8C:50': ['Intel', 'pc'], 'FC:F8:AE': ['Intel', 'pc'], 'DC:41:A9': ['Intel', 'pc'],

  '00:E0:4C': ['Realtek', 'pc'], '52:54:00': ['QEMU / VM', 'server'], '00:0C:29': ['VMware', 'server'],
  '00:50:56': ['VMware', 'server'], '00:15:5D': ['Microsoft Hyper-V', 'server'], '08:00:27': ['VirtualBox', 'server'],
  '1C:1B:0D': ['Gigabyte', 'pc'], '40:8D:5C': ['Gigabyte', 'pc'], '74:D4:35': ['Gigabyte', 'pc'],
  '00:D8:61': ['MSI', 'pc'], '4C:CC:6A': ['MSI', 'pc'], 'D8:CB:8A': ['MSI', 'pc'],
  'D8:50:E6': ['ASUS PC', 'pc'], '70:85:C2': ['ASRock', 'pc'],
  'B8:27:EB': ['Raspberry Pi', 'server'], 'DC:A6:32': ['Raspberry Pi', 'server'], 'E4:5F:01': ['Raspberry Pi', 'server'],
  '2C:CF:67': ['Raspberry Pi', 'server'],
  '18:03:73': ['Dell', 'pc'], 'D4:BE:D9': ['Dell', 'pc'], 'F8:BC:12': ['Dell', 'pc'],
  '3C:D9:2B': ['HP', 'pc'], '9C:8E:99': ['HP', 'pc'], 'D4:85:64': ['HP', 'pc'],
  '00:1C:25': ['Lenovo', 'pc'], '54:EE:75': ['Lenovo', 'pc'], '98:FA:9B': ['Lenovo', 'pc'],

  // === TVs, CONSOLES, IOT ===
  '00:1E:75': ['LG Smart TV', 'tv'], '10:68:3F': ['LG Electronics', 'tv'], '34:4D:F7': ['LG Smart TV', 'tv'],
  '64:99:5D': ['LG Smart TV', 'tv'], 'A8:23:FE': ['LG Smart TV', 'tv'], 'CC:2D:8C': ['LG Smart TV', 'tv'],
  '00:1D:BA': ['Sony / PlayStation', 'console'], '28:0D:FC': ['PlayStation', 'console'], '70:9E:29': ['PlayStation', 'console'],
  'A8:E3:EE': ['Sony', 'tv'], 'BC:60:A7': ['PlayStation', 'console'], 'F8:46:1C': ['PlayStation', 'console'],
  '7C:BB:8A': ['Nintendo Switch', 'console'], '98:B6:E9': ['Nintendo', 'console'],
  '28:18:78': ['Microsoft Xbox', 'console'], '7C:1E:52': ['Microsoft Xbox', 'console'],
  '00:09:DF': ['Vestel TV', 'tv'], '2C:33:7A': ['Arçelik / Beko', 'tv'],
  '18:FE:34': ['Espressif (Akıllı Ev / IoT)', 'iot'], '24:0A:C4': ['Espressif (IoT)', 'iot'],
  '24:6F:28': ['Espressif (IoT)', 'iot'], '30:AE:A4': ['Espressif (IoT)', 'iot'],
  '5C:CF:7F': ['Espressif (IoT)', 'iot'], '84:CC:A8': ['Espressif (IoT)', 'iot'],
  'A4:CF:12': ['Espressif (IoT)', 'iot'], 'CC:50:E3': ['Espressif (IoT)', 'iot'],
  'DC:4F:22': ['Espressif (IoT)', 'iot'], 'EC:FA:BC': ['Espressif (IoT)', 'iot'],
  '10:D5:61': ['Tuya Akıllı Cihaz', 'iot'], 'D8:F1:5B': ['Tuya Akıllı Cihaz', 'iot'],
  '00:17:88': ['Philips Hue', 'iot'], 'F4:F5:D8': ['Google / Chromecast', 'tv'],
  '54:60:09': ['Google / Chromecast', 'tv'], '74:C2:46': ['Amazon / Echo', 'iot'],
  '44:65:0D': ['Amazon', 'iot'], 'B0:4A:39': ['Roborock', 'iot']
};

export function normalizeMac(mac) {
  if (!mac) return '';
  return mac.toUpperCase().replace(/-/g, ':').replace(/[^0-9A-F:]/g, '').trim();
}

export function isRandomizedMac(mac) {
  const norm = normalizeMac(mac);
  const firstOctet = parseInt(norm.split(':')[0], 16);
  if (Number.isNaN(firstOctet)) return false;
  // Bit 1 (0x02) = Locally Administered Address (used by iOS/Android/Windows MAC randomization)
  return (firstOctet & 0x02) === 0x02 && (firstOctet & 0x01) === 0;
}

export function lookupVendor(mac) {
  const norm = normalizeMac(mac);
  const parts = norm.split(':');
  if (parts.length < 3) return { vendor: 'Bilinmiyor', type: 'unknown', randomized: false };
  const prefix = parts.slice(0, 3).join(':');
  const hit = OUI_DB[prefix];
  if (hit) {
    return { vendor: hit[0], type: hit[1], randomized: false };
  }
  const randomized = isRandomizedMac(norm);
  if (randomized) {
    return { vendor: 'Gizli MAC (Telefon/Tablet)', type: 'phone', randomized: true };
  }
  return { vendor: 'Bilinmeyen Üretici', type: 'unknown', randomized: false };
}
