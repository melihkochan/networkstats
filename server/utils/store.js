import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'netpulse-store.json');

const DEFAULT_DATA = {
  modemProfile: null,
  modemCredentialsEnc: null,
  knownDevices: {}, // mac -> { label, trusted, firstSeen, lastSeen }
  speedHistory: [], // last 30 speed tests
  dnsBackup: {},    // interfaceAlias -> { servers, dhcp }
  actionLogs: []    // last 50 optimization/modem actions
};

function getMachineKey() {
  const seed = `netpulse-v1:${os.hostname()}:${os.userInfo().username}:${process.platform}`;
  return crypto.createHash('sha256').update(seed).digest();
}

export function encryptSecret(obj) {
  const key = getMachineKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = JSON.stringify(obj);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64')
  };
}

export function decryptSecret(payload) {
  if (!payload || !payload.iv || !payload.tag || !payload.data) return null;
  try {
    const key = getMachineKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(payload.data, 'base64')),
      decipher.final()
    ]);
    return JSON.parse(dec.toString('utf8'));
  } catch {
    return null;
  }
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_DATA, null, 2), 'utf8');
  }
}

export function readStore() {
  ensureStore();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return { ...DEFAULT_DATA, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_DATA };
  }
}

export function writeStore(patch) {
  const current = readStore();
  const next = typeof patch === 'function' ? patch(current) : { ...current, ...patch };
  ensureStore();
  fs.writeFileSync(DATA_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export function addActionLog(action, status, detail = '') {
  writeStore((s) => {
    const logs = [
      { id: Date.now(), time: new Date().toISOString(), action, status, detail },
      ...(s.actionLogs || [])
    ].slice(0, 60);
    return { ...s, actionLogs: logs };
  });
}

export function addSpeedHistory(result) {
  writeStore((s) => {
    const hist = [
      {
        time: new Date().toISOString(),
        downloadMbps: result.downloadMbps,
        uploadMbps: result.uploadMbps,
        idlePingMs: result.idlePingMs,
        downloadPingMs: result.downloadPingMs,
        uploadPingMs: result.uploadPingMs,
        bufferbloatGrade: result.bufferbloatGrade,
        jitterMs: result.jitterMs
      },
      ...(s.speedHistory || [])
    ].slice(0, 30);
    return { ...s, speedHistory: hist };
  });
}

export function saveModemCredentials(creds) {
  if (!creds) {
    writeStore({ modemCredentialsEnc: null });
    return;
  }
  const enc = encryptSecret(creds);
  writeStore({ modemCredentialsEnc: enc });
}

export function getModemCredentials() {
  const s = readStore();
  return decryptSecret(s.modemCredentialsEnc);
}
