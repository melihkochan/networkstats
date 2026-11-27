import { execFile, exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';

const execFileAsync = promisify(execFile);
const execAsync = promisify(exec);

/**
 * Run a Windows executable safely with UTF-8 output where applicable.
 */
export async function runCmd(command, args = [], options = {}) {
  const timeout = options.timeout ?? 15000;
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      timeout,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
      encoding: 'utf8',
      ...options
    });
    return { ok: true, stdout: stdout || '', stderr: stderr || '' };
  } catch (err) {
    return {
      ok: false,
      stdout: err.stdout || '',
      stderr: err.stderr || err.message || '',
      code: err.code
    };
  }
}

/**
 * Run a shell command via cmd.exe with chcp 65001 (UTF-8) so Turkish Windows output doesn't garble.
 */
export async function runCmdUtf8(cmdLine, timeout = 15000) {
  try {
    const { stdout, stderr } = await execAsync(`chcp 65001 >nul && ${cmdLine}`, {
      timeout,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
      encoding: 'utf8'
    });
    return { ok: true, stdout: stdout || '', stderr: stderr || '' };
  } catch (err) {
    return {
      ok: false,
      stdout: err.stdout || '',
      stderr: err.stderr || err.message || '',
      code: err.code
    };
  }
}

/**
 * Run PowerShell script with UTF-8 console output and encoded command (prevents quoting issues).
 */
export async function runPS(script, timeout = 20000) {
  const wrapped = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8; ${script}`;
  const encoded = Buffer.from(wrapped, 'utf16le').toString('base64');
  return runCmd(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { timeout }
  );
}

/**
 * Run PowerShell script and parse JSON stdout safely.
 */
export async function runPSJson(script, timeout = 20000) {
  const res = await runPS(script, timeout);
  if (!res.ok && !res.stdout.trim()) {
    return { ok: false, data: null, error: res.stderr || 'PowerShell error' };
  }
  const raw = res.stdout.trim();
  if (!raw) return { ok: true, data: null };
  try {
    // Strip BOM or non-JSON leading warnings if present
    const startIdx = raw.search(/[\[{]/);
    const cleaned = startIdx >= 0 ? raw.slice(startIdx) : raw;
    return { ok: true, data: JSON.parse(cleaned) };
  } catch (e) {
    return { ok: false, data: null, error: `JSON parse failed: ${e.message}`, raw };
  }
}

let cachedAdminStatus = null;

/**
 * Check if current Node process runs with Administrator privileges on Windows.
 */
export async function isAdmin() {
  if (cachedAdminStatus !== null) return cachedAdminStatus;
  const res = await runPS(
    '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
    5000
  );
  cachedAdminStatus = res.stdout.trim().toLowerCase() === 'true';
  return cachedAdminStatus;
}

/**
 * Execute an administrative PowerShell script.
 * If already elevated, runs directly.
 * Otherwise writes a temporary script and triggers Windows UAC prompt (-Verb RunAs) so user can approve 1-click fixes.
 */
export async function runElevatedPS(script, timeout = 30000) {
  const elevated = await isAdmin();
  if (elevated) {
    return runPS(script, timeout);
  }

  const tmpDir = os.tmpdir();
  const id = `netpulse_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const scriptPath = path.join(tmpDir, `${id}.ps1`);
  const outPath = path.join(tmpDir, `${id}.out.txt`);

  const wrappedScript = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try {
  $res = & {
${script}
  } | Out-String
  "OK:" + $res | Out-File -FilePath '${outPath.replace(/'/g, "''")}' -Encoding UTF8
} catch {
  "ERR:" + $_.Exception.Message | Out-File -FilePath '${outPath.replace(/'/g, "''")}' -Encoding UTF8
}
`;

  try {
    fs.writeFileSync(scriptPath, wrappedScript, 'utf8');
    const launcher = `
$p = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"' -Verb RunAs -Wait -PassThru
exit $p.ExitCode
`;
    const launchRes = await runPS(launcher, timeout);
    let output = '';
    if (fs.existsSync(outPath)) {
      output = fs.readFileSync(outPath, 'utf8').replace(/^\uFEFF/, '').trim();
    }
    if (output.startsWith('OK:')) {
      return { ok: true, stdout: output.slice(3).trim(), stderr: '', elevatedViaUAC: true };
    }
    if (output.startsWith('ERR:')) {
      return { ok: false, stdout: '', stderr: output.slice(4).trim(), elevatedViaUAC: true };
    }
    if (!launchRes.ok) {
      return {
        ok: false,
        stdout: '',
        stderr: 'Yönetici izni (UAC) reddedildi veya çalıştırılamadı. Uygulamayı start-admin.bat ile başlatabilirsiniz.',
        needsAdmin: true
      };
    }
    return { ok: true, stdout: output, stderr: '', elevatedViaUAC: true };
  } finally {
    try { if (fs.existsSync(scriptPath)) fs.unlinkSync(scriptPath); } catch {}
    try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch {}
  }
}

export function isValidIPv4(ip) {
  if (typeof ip !== 'string') return false;
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every(p => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

export function isValidPort(port) {
  const n = Number(port);
  return Number.isInteger(n) && n >= 1 && n <= 65535;
}
