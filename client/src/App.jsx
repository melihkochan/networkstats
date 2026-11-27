import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Radio,
  Router,
  Gauge,
  Laptop,
  Activity,
  Zap,
  Sparkles,
  Globe2,
  RefreshCw,
  Shield,
  CheckCircle2,
  AlertTriangle,
  X
} from 'lucide-react';
import { apiRequest, createTelemetrySocket } from './api.js';
import OverviewPage from './pages/OverviewPage.jsx';
import WifiSpectrumPage from './pages/WifiSpectrumPage.jsx';
import ModemControlPage from './pages/ModemControlPage.jsx';
import SpeedBottleneckPage from './pages/SpeedBottleneckPage.jsx';
import RegionIntelPage from './pages/RegionIntelPage.jsx';
import DevicesPage from './pages/DevicesPage.jsx';
import ProcessesPage from './pages/ProcessesPage.jsx';
import OptimizerPage from './pages/OptimizerPage.jsx';
import AssistantPage from './pages/AssistantPage.jsx';

const NAV_ITEMS = [
  { id: 'overview', label: 'Genel Bakış', icon: LayoutDashboard },
  { id: 'region', label: 'Bölge & Radar', icon: Globe2 },
  { id: 'wifi', label: 'Wi-Fi Spektrum', icon: Radio },
  { id: 'modem', label: 'Modem & Port', icon: Router },
  { id: 'speed', label: 'Hız & Darboğaz', icon: Gauge },
  { id: 'devices', label: 'Bağlı Cihazlar', icon: Laptop },
  { id: 'processes', label: 'Uygulamalar', icon: Activity },
  { id: 'optimizer', label: 'Optimizasyon', icon: Zap },
  { id: 'assistant', label: 'Ağ Doktoru', icon: Sparkles }
];

export default function App() {
  const [tab, setTab] = useState('overview');
  const [appState, setAppState] = useState({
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
    diagnostics: null,
    speedHistory: [],
    actionLogs: [],
    modemCatalog: []
  });

  const [trafficHistory, setTrafficHistory] = useState([]);
  const [pingHistory, setPingHistory] = useState([]);
  const [fullScanRunning, setFullScanRunning] = useState(false);
  const [scanProgress, setScanProgress] = useState(null);
  const [speedRunning, setSpeedRunning] = useState(false);
  const [speedProgress, setSpeedProgress] = useState(null);
  const [loadingMap, setLoadingMap] = useState({});
  const [toast, setToast] = useState(null);

  const notify = useCallback((type, message) => {
    setToast({ type, message, id: Date.now() });
    setTimeout(() => {
      setToast((cur) => (cur && Date.now() - cur.id >= 4800 ? null : cur));
    }, 5000);
  }, []);

  const loadInitialState = useCallback(async () => {
    const data = await apiRequest('/api/state');
    if (data && !data.error) {
      setAppState((prev) => ({ ...prev, ...data }));
      if (Array.isArray(data.trafficHistory)) setTrafficHistory(data.trafficHistory);
      if (Array.isArray(data.pingHistory)) setPingHistory(data.pingHistory);
    }
  }, []);

  useEffect(() => {
    loadInitialState();
    const disconnect = createTelemetrySocket((msg) => {
      if (msg.type === 'init') {
        if (Array.isArray(msg.payload?.trafficHistory)) setTrafficHistory(msg.payload.trafficHistory);
        if (Array.isArray(msg.payload?.pingHistory)) setPingHistory(msg.payload.pingHistory);
      } else if (msg.type === 'traffic' && msg.payload) {
        setTrafficHistory((prev) => [...prev.slice(-59), msg.payload]);
      } else if (msg.type === 'ping' && msg.payload) {
        setPingHistory((prev) => [...prev.slice(-59), msg.payload]);
      } else if (msg.type === 'scan_progress') {
        setScanProgress(msg.payload);
      } else if (msg.type === 'speedtest_progress') {
        setSpeedProgress(msg.payload);
      }
    });
    return disconnect;
  }, [loadInitialState]);

  const setBusy = (key, val) => setLoadingMap((m) => ({ ...m, [key]: val }));

  const handleFullScan = async () => {
    setFullScanRunning(true);
    setScanProgress({ percent: 5, message: 'Tam ağ analizi başlatılıyor...' });
    try {
      const res = await apiRequest('/api/scan/full', { method: 'POST' });
      if (res.ok) {
        setAppState((prev) => ({ ...prev, ...res }));
        notify('success', `Tam ağ taraması tamamlandı! Sağlık Skoru: ${res.diagnostics?.overallScore}/100`);
      } else {
        notify('error', res.error || 'Tarama tamamlanamadı');
      }
    } finally {
      setFullScanRunning(false);
      setTimeout(() => setScanProgress(null), 1500);
    }
  };

  const handleRefreshWifi = async () => {
    setBusy('wifi', true);
    try {
      const res = await apiRequest('/api/wifi');
      if (res.wifi) setAppState((p) => ({ ...p, wifi: res.wifi, diagnostics: res.diagnostics || p.diagnostics }));
    } finally {
      setBusy('wifi', false);
    }
  };

  const handleRefreshDevices = async (quick = false) => {
    setBusy('devices', true);
    try {
      const res = await apiRequest(`/api/devices${quick ? '?quick=1' : ''}`);
      if (res.lan) setAppState((p) => ({ ...p, lan: res.lan, diagnostics: res.diagnostics || p.diagnostics }));
    } finally {
      setBusy('devices', false);
    }
  };

  const handleDetectModem = async () => {
    setBusy('modem', true);
    try {
      const res = await apiRequest('/api/modem/detect');
      setAppState((p) => ({
        ...p,
        modem: res.modem || p.modem,
        upnp: res.upnp || p.upnp,
        diagnostics: res.diagnostics || p.diagnostics
      }));
      if (res.modem) {
        notify('success', `Modem algılandı: ${res.modem.brand} ${res.modem.model || res.modem.gatewayIp}`);
      }
    } finally {
      setBusy('modem', false);
    }
  };

  const handleRefreshProcesses = async () => {
    setBusy('processes', true);
    try {
      const res = await apiRequest('/api/processes');
      if (res.processes) setAppState((p) => ({ ...p, processes: res }));
    } finally {
      setBusy('processes', false);
    }
  };

  const handleRunSpeedTest = async () => {
    setSpeedRunning(true);
    setSpeedProgress({ percent: 2, message: 'Test sunucusuna bağlanılıyor...' });
    try {
      const res = await apiRequest('/api/speedtest', { method: 'POST' });
      if (res.ok) {
        setAppState((p) => ({
          ...p,
          speed: res,
          speedHistory: res.speedHistory || p.speedHistory,
          diagnostics: res.diagnostics || p.diagnostics
        }));
        notify('success', `Hız Testi Bitti: ↓${res.downloadMbps} Mbps / ↑${res.uploadMbps} Mbps · Bufferbloat: ${res.bufferbloatGrade}`);
      } else {
        notify('error', res.error || 'Hız testi başarısız');
      }
    } finally {
      setSpeedRunning(false);
    }
  };

  const handleRunBottleneck = async () => {
    setBusy('bottleneck', true);
    try {
      const res = await apiRequest('/api/bottleneck', { method: 'POST' });
      if (res.bottleneck) {
        setAppState((p) => ({ ...p, bottleneck: res.bottleneck, diagnostics: res.diagnostics || p.diagnostics }));
        notify('success', `Darboğaz Teşhisi: ${res.bottleneck.culprit}`);
      }
    } finally {
      setBusy('bottleneck', false);
    }
  };

  const handleScanRegion = async (targetPackageMbps = 100) => {
    setBusy('region', true);
    try {
      const res = await apiRequest('/api/region', {
        method: 'POST',
        body: JSON.stringify({ targetPackageMbps })
      });
      if (res.region) {
        setAppState((p) => ({ ...p, region: res.region, diagnostics: res.diagnostics || p.diagnostics }));
        notify('success', `Bölge Radarı güncellendi (${res.region.geo?.isp || 'ISS'} · TR Ort: ${res.region.summary?.avgTrMs ?? '-'} ms)`);
      }
    } finally {
      setBusy('region', false);
    }
  };

  const handleApplyChannelQuick = async ({ band, channel }) => {
    setBusy('finding', true);
    try {
      const res = await apiRequest('/api/modem/wifi-channel', {
        method: 'POST',
        body: JSON.stringify({ band, channel })
      });
      if (res.ok) {
        notify('success', res.message);
      } else {
        notify('warning', res.error || 'Önce Modem & Port sekmesinden giriş bilgilerinizi girin.');
        setTab('modem');
      }
    } finally {
      setBusy('finding', false);
    }
  };

  const handleExecuteFindingAction = async (action) => {
    if (!action) return;
    if (action.type === 'navigate') {
      setTab(action.target);
      return;
    }
    if (action.type === 'apply_dns') {
      setBusy('finding', true);
      try {
        const res = await apiRequest('/api/optimize/dns', {
          method: 'POST',
          body: JSON.stringify({ primaryDns: action.primaryDns, secondaryDns: action.secondaryDns })
        });
        notify(res.ok ? 'success' : 'error', res.message || res.error);
      } finally {
        setBusy('finding', false);
      }
      return;
    }
    if (action.type === 'optimize_tcp') {
      setBusy('finding', true);
      try {
        const res = await apiRequest('/api/optimize/tcp/apply', { method: 'POST' });
        if (res.tcpAudit) setAppState((p) => ({ ...p, tcpAudit: res.tcpAudit }));
        notify(res.ok ? 'success' : 'error', res.message || res.error);
      } finally {
        setBusy('finding', false);
      }
      return;
    }
    if (action.type === 'apply_wifi_channel') {
      await handleApplyChannelQuick({ band: action.band, channel: action.channel });
    }
  };

  const latestTraffic = trafficHistory[trafficHistory.length - 1] || { rxMbps: 0, txMbps: 0 };

  return (
    <div className="min-h-screen bg-surface-950 bg-grid-pattern text-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-surface-900/90 border-b lg:border-b-0 lg:border-r border-slate-800/90 shrink-0 flex flex-col">
        <div className="p-5 flex items-center justify-between lg:justify-start gap-3 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shadow-glow">
              <Zap className="w-5 h-5 text-slate-950 fill-current" />
            </div>
            <div>
              <div className="font-bold text-[15px] tracking-tight text-white leading-tight">
                <span className="bg-gradient-to-r from-sky-400 to-indigo-400 bg-clip-text text-transparent">Kochan</span>{' '}
                <span>NetPulse</span>
              </div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mt-0.5">Ağ Kontrol Merkezi</div>
            </div>
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-sky-500/15 text-sky-300 border border-sky-400/30 shadow-glow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-400' : 'text-slate-500'}`} />
                <span>{item.label}</span>
                {item.id === 'devices' && appState.lan?.newDeviceCount > 0 && (
                  <span className="ml-auto px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono text-[10px]">
                    {appState.lan.newDeviceCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom System Status Card */}
        <div className="hidden lg:block p-4 border-t border-slate-800/80 space-y-2 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Yetki Modu</span>
            <span className={`font-mono px-2 py-0.5 rounded ${appState.system?.isAdmin ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>
              {appState.system?.isAdmin ? 'Yönetici' : 'Standart (UAC)'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Yerel IP</span>
            <span className="font-mono text-slate-200">{appState.system?.primary?.ipv4?.[0] || '-'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Modem IP</span>
            <span className="font-mono text-sky-300">{appState.system?.primary?.gateways?.[0] || '-'}</span>
          </div>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Live Header */}
        <header className="sticky top-0 z-20 bg-surface-950/85 backdrop-blur-md border-b border-slate-800/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-sky-400">↓ {latestTraffic.rxMbps} Mbps</span>
              <span className="text-slate-600">|</span>
              <span className="text-purple-400">↑ {latestTraffic.txMbps} Mbps</span>
            </div>
            {appState.modem && (
              <button
                onClick={() => setTab('modem')}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
              >
                <Router className="w-3.5 h-3.5 text-indigo-400" />
                <span>{appState.modem.brand}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {appState.system && !appState.system.isAdmin && (
              <span
                title="DNS/MTU değişikliklerinde Windows UAC onayı otomatik sorulur veya start-admin.bat ile açabilirsiniz."
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-400"
              >
                <Shield className="w-3.5 h-3.5 text-sky-400" /> UAC Destekli
              </span>
            )}
            <button
              onClick={handleFullScan}
              disabled={fullScanRunning}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-2 transition shadow-glow"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fullScanRunning ? 'animate-spin' : ''}`} />
              {fullScanRunning ? 'Tam Tarama Sürüyor...' : 'Tam Ağ Taraması'}
            </button>
          </div>
        </header>

        {/* Live Full Scan Progress Strip */}
        {scanProgress && (
          <div className="bg-sky-500/10 border-b border-sky-500/25 px-5 py-2.5 flex items-center gap-4">
            <RefreshCw className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
            <div className="flex-1">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-sky-200 font-medium">{scanProgress.message}</span>
                <span className="font-mono text-sky-300">%{scanProgress.percent}</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                <div className="h-full bg-sky-400 transition-all duration-300" style={{ width: `${scanProgress.percent}%` }} />
              </div>
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 max-w-md animate-fade-in">
            <div
              className={`rounded-2xl border px-4 py-3 shadow-2xl flex items-start gap-3 text-xs backdrop-blur-md ${
                toast.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                  : toast.type === 'warning'
                  ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
                  : 'bg-rose-950/90 border-rose-500/40 text-rose-100'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-relaxed">{toast.message}</span>
              <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active Page Content */}
        <main className="p-5 lg:p-7 max-w-7xl w-full mx-auto flex-1">
          {tab === 'overview' && (
            <OverviewPage
              appState={appState}
              trafficHistory={trafficHistory}
              pingHistory={pingHistory}
              onNavigate={setTab}
              onRunFullScan={handleFullScan}
              fullScanRunning={fullScanRunning}
              onExecuteFindingAction={handleExecuteFindingAction}
              busyAction={Boolean(loadingMap.finding)}
            />
          )}
          {tab === 'region' && (
            <RegionIntelPage
              region={appState.region}
              wifi={appState.wifi}
              modemData={appState.modemData}
              loading={Boolean(loadingMap.region)}
              onScanRegion={handleScanRegion}
              onNavigate={setTab}
            />
          )}
          {tab === 'wifi' && (
            <WifiSpectrumPage
              wifi={appState.wifi}
              onRefresh={handleRefreshWifi}
              loading={Boolean(loadingMap.wifi)}
              onApplyChannel={handleApplyChannelQuick}
              onNavigate={setTab}
            />
          )}
          {tab === 'modem' && (
            <ModemControlPage
              appState={appState}
              onDetectModem={handleDetectModem}
              onModemDataUpdated={(data) =>
                setAppState((p) => ({ ...p, modemData: data, diagnostics: data.diagnostics || p.diagnostics }))
              }
              onUpnpUpdated={(upnp) => setAppState((p) => ({ ...p, upnp }))}
              onNotify={notify}
              loading={Boolean(loadingMap.modem)}
            />
          )}
          {tab === 'speed' && (
            <SpeedBottleneckPage
              speed={appState.speed}
              speedProgress={speedProgress}
              speedRunning={speedRunning}
              speedHistory={appState.speedHistory}
              bottleneck={appState.bottleneck}
              bottleneckRunning={Boolean(loadingMap.bottleneck)}
              onRunSpeedTest={handleRunSpeedTest}
              onRunBottleneck={handleRunBottleneck}
            />
          )}
          {tab === 'devices' && (
            <DevicesPage
              lan={appState.lan}
              onRefresh={handleRefreshDevices}
              loading={Boolean(loadingMap.devices)}
              onNotify={notify}
            />
          )}
          {tab === 'processes' && (
            <ProcessesPage
              processes={appState.processes}
              trafficHistory={trafficHistory}
              onRefresh={handleRefreshProcesses}
              loading={Boolean(loadingMap.processes)}
            />
          )}
          {tab === 'optimizer' && (
            <OptimizerPage
              appState={appState}
              onDnsUpdated={(dns, diagnostics) => setAppState((p) => ({ ...p, dns, diagnostics: diagnostics || p.diagnostics }))}
              onTcpUpdated={(tcpAudit) => setAppState((p) => ({ ...p, tcpAudit }))}
              onMtuUpdated={(mtu) => setAppState((p) => ({ ...p, mtu }))}
              onActionLogsUpdated={(actionLogs) => setAppState((p) => ({ ...p, actionLogs }))}
              onNotify={notify}
            />
          )}
          {tab === 'assistant' && <AssistantPage onExecuteFindingAction={handleExecuteFindingAction} />}
        </main>
      </div>
    </div>
  );
}
