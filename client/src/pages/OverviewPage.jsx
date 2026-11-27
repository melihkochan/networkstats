import React from 'react';
import {
  Wifi,
  Router,
  Gauge,
  Laptop,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Zap,
  ShieldAlert,
  Activity,
  RefreshCw
} from 'lucide-react';
import HealthRing from '../components/HealthRing.jsx';
import LiveTrafficChart from '../components/LiveTrafficChart.jsx';
import LivePingChart from '../components/LivePingChart.jsx';

const PILLAR_LABELS = {
  wifi: 'Wi-Fi Kalitesi',
  speed: 'Hız & Bufferbloat',
  latency: 'Gecikme & Kararlılık',
  security: 'Ağ Güvenliği',
  system: 'DNS & Sistem'
};

export default function OverviewPage({
  appState,
  trafficHistory,
  pingHistory = [],
  onNavigate,
  onRunFullScan,
  fullScanRunning,
  onExecuteFindingAction,
  busyAction
}) {
  const { system, wifi, lan, modem, upnp, speed, bottleneck, diagnostics } = appState;
  const latestTraffic = trafficHistory[trafficHistory.length - 1] || { rxMbps: 0, txMbps: 0, totalRxGB: 0, totalTxGB: 0 };

  const primary = system?.primary;
  const activeWifi = wifi?.activeInterface;
  const hasScanned = Boolean(wifi || lan || modem || bottleneck);

  const sevStyle = (sev) => {
    if (sev === 'critical') return 'border-rose-500/40 bg-rose-500/10 text-rose-200';
    if (sev === 'warning') return 'border-amber-500/35 bg-amber-500/10 text-amber-200';
    if (sev === 'opportunity') return 'border-sky-500/35 bg-sky-500/10 text-sky-200';
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200';
  };

  return (
    <div className="space-y-6">
      {/* Empty state prompt if first open before scan */}
      {!hasScanned && (
        <div className="glass-card rounded-2xl p-6 border-sky-500/30 shadow-glow flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-sky-400" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Ağınızı Derinlemesine Analiz Etmeye Hazırız</h2>
              <p className="text-sm text-slate-400 mt-1">
                Tek tıkla çevredeki Wi-Fi kanallarını, ağdaki tüm cihazları, modeminizi, DNS hızlarını, açık uygulamaları ve darboğaz noktasını otomatik tarayalım.
              </p>
            </div>
          </div>
          <button
            onClick={onRunFullScan}
            disabled={fullScanRunning}
            className="px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-sm flex items-center gap-2 shrink-0 transition shadow-glow"
          >
            <RefreshCw className={`w-4 h-4 ${fullScanRunning ? 'animate-spin' : ''}`} />
            {fullScanRunning ? 'Taranıyor...' : 'Tam Ağ Taramasını Başlat'}
          </button>
        </div>
      )}

      {/* Top Row: Health Score + Live KPI Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Health Score Card */}
        <div className="xl:col-span-5 glass-card rounded-2xl p-6 flex flex-col sm:flex-row items-center gap-6">
          <div className="shrink-0">
            <HealthRing
              score={diagnostics?.overallScore ?? 0}
              grade={diagnostics?.grade ?? 'Tarama Bekliyor'}
            />
          </div>
          <div className="flex-1 w-full space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Ağ Sağlık Skoru</h3>
              <span className="text-xs text-slate-400 font-mono">
                {diagnostics?.criticalCount || 0} kritik · {diagnostics?.warningCount || 0} uyarı
              </span>
            </div>
            {Object.entries(PILLAR_LABELS).map(([key, label]) => {
              const val = diagnostics?.pillars?.[key] ?? 0;
              const barColor =
                val >= 85 ? 'bg-emerald-400' : val >= 70 ? 'bg-sky-400' : val >= 50 ? 'bg-amber-400' : 'bg-rose-500';
              return (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">{label}</span>
                    <span className="font-mono text-slate-200 tabular-nums">{val}/100</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor} transition-all duration-700`}
                      style={{ width: `${val}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4 Live KPI Cards */}
        <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Wi-Fi / Link KPI */}
          <div
            onClick={() => onNavigate('wifi')}
            className="glass-card glass-card-hover rounded-2xl p-5 cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Bağlantı & Wi-Fi</span>
              <Wifi className="w-4 h-4 text-sky-400" />
            </div>
            <div className="mt-3">
              {wifi?.connected && activeWifi ? (
                <>
                  <div className="text-xl font-bold text-white truncate">{activeWifi.ssid}</div>
                  <div className="text-xs text-slate-400 mt-1 font-mono">
                    {activeWifi.band} · Kanal {activeWifi.channel} · Sinyal %{activeWifi.signalPercent} ({activeWifi.rssiDbm} dBm)
                  </div>
                  <div className="text-xs text-sky-300 mt-1">
                    Link: {activeWifi.receiveRateMbps} Mbps · Parazit: %{wifi.analysis?.currentCongestion ?? 0}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xl font-bold text-white truncate">{primary?.name || 'Aktif Ağ'}</div>
                  <div className="text-xs text-emerald-400 mt-1">
                    {primary?.type === 'Ethernet' ? 'Kablolu Ethernet (Parazitsiz)' : 'Wi-Fi Tarama Bekleniyor'}
                  </div>
                  <div className="text-xs text-slate-400 mt-1 font-mono">
                    IP: {primary?.ipv4?.[0] || '-'} · {primary?.speedBps ? `${Math.round(primary.speedBps / 1e6)} Mbps` : '-'}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Speed & Bufferbloat KPI */}
          <div
            onClick={() => onNavigate('speed')}
            className="glass-card glass-card-hover rounded-2xl p-5 cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Hız & Bufferbloat</span>
              <Gauge className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-3">
              {speed?.ok ? (
                <>
                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl font-bold font-mono text-white">{speed.downloadMbps}</span>
                    <span className="text-xs text-slate-400">↓ Mbps</span>
                    <span className="text-lg font-semibold font-mono text-purple-300">{speed.uploadMbps}</span>
                    <span className="text-xs text-slate-400">↑</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 text-xs">
                    <span className="text-slate-400 font-mono">Ping: {speed.idlePingMs}ms</span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-mono font-semibold">
                      Bufferbloat: {speed.bufferbloatGrade}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-lg font-semibold text-slate-200">Henüz Ölçülmedi</div>
                  <div className="text-xs text-slate-400 mt-1">
                    {bottleneck?.cfStats?.avgMs
                      ? `İnternet Ping: ${bottleneck.cfStats.avgMs} ms · Modem: ${bottleneck.gatewayStats?.avgMs ?? '-'} ms`
                      : 'Hız ve yük altında ping testi için tıklayın →'}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Modem KPI */}
          <div
            onClick={() => onNavigate('modem')}
            className="glass-card glass-card-hover rounded-2xl p-5 cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Modem & UPnP</span>
              <Router className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="mt-3">
              <div className="text-xl font-bold text-white truncate">
                {modem ? `${modem.brand} ${modem.model || ''}`.trim() : primary?.gateways?.[0] || 'Algılanmadı'}
              </div>
              <div className="text-xs text-slate-400 mt-1 font-mono">
                Gateway: {modem?.gatewayIp || primary?.gateways?.[0] || '-'}
              </div>
              <div className="flex items-center gap-2 mt-1.5 text-xs">
                <span className={upnp?.enabled ? 'text-emerald-400' : 'text-amber-400'}>
                  {upnp?.enabled ? `UPnP Açık (${upnp.portMappings?.length || 0} port)` : 'Modem Panelinden Bağlan →'}
                </span>
                {upnp?.natType === 'CGNAT' && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px]">CGNAT</span>
                )}
              </div>
            </div>
          </div>

          {/* Connected Devices KPI */}
          <div
            onClick={() => onNavigate('devices')}
            className="glass-card glass-card-hover rounded-2xl p-5 cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Ağdaki Cihazlar</span>
              <Laptop className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-3">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-white">{lan?.totalCount ?? '-'}</span>
                <span className="text-xs text-slate-400">aktif cihaz</span>
              </div>
              <div className="text-xs text-slate-400 mt-1 font-mono">
                Alt Ağ: {lan?.subnet || '-'}
              </div>
              <div className="text-xs mt-1">
                {lan?.newDeviceCount > 0 ? (
                  <span className="text-amber-300 font-medium">{lan.newDeviceCount} yeni/tanımlanmamış cihaz!</span>
                ) : lan ? (
                  <span className="text-emerald-400">Tüm cihazlar izleniyor</span>
                ) : (
                  <span className="text-slate-400">Taramak için tıklayın →</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Live Traffic Chart + Live Ping/Lag Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Canlı Ağ Trafiği (Anlık)</h3>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-sky-400">↓ {latestTraffic.rxMbps} Mbps</span>
              <span className="text-purple-400">↑ {latestTraffic.txMbps} Mbps</span>
            </div>
          </div>
          <LiveTrafficChart data={trafficHistory} height={195} />
        </div>

        <div className="lg:col-span-6 glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Canlı Ping & Lag Spike Monitörü</h3>
            </div>
            <button
              onClick={() => onNavigate('region')}
              className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1"
            >
              Oyun Radarı <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <LivePingChart data={pingHistory} height={165} />
        </div>
      </div>

      {/* Bottleneck Quick Strip */}
      <div className="glass-card rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 flex-1">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-sky-400" />
            Darboğaz Özeti: {bottleneck ? bottleneck.culprit : 'Henüz analiz edilmedi'}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {bottleneck
              ? bottleneck.explanation
              : 'Tam tarama veya Darboğaz Testi çalıştırdığınızda yavaşlığın PC, Modem yoksa ISS tarafında mı olduğu burada anlık özetlenir.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('speed')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-white transition"
          >
            Darboğaz Detayı
          </button>
          <button
            onClick={() => onNavigate('assistant')}
            className="px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-xs font-medium text-sky-300 transition flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ağ Doktoruna Sor
          </button>
        </div>
      </div>

      {/* Prioritized Findings & 1-Click Fixes */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-white">Tespit Edilen Sorunlar & Tek Tık Çözümler</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              İnternetinizi yavaşlatan tüm etkenler önem sırasına göre listelenir.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {diagnostics?.findings?.length || 0} tespit
          </span>
        </div>

        <div className="space-y-3">
          {(diagnostics?.findings || []).map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${sevStyle(item.severity)}`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 shrink-0">
                  {item.severity === 'critical' ? (
                    <ShieldAlert className="w-5 h-5 text-rose-400" />
                  ) : item.severity === 'warning' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-400" />
                  ) : item.severity === 'good' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Sparkles className="w-5 h-5 text-sky-400" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-slate-950/50 border border-white/10">
                      {item.category}
                    </span>
                    <span className="text-sm font-semibold text-white">{item.title}</span>
                    {item.impact && (
                      <span className="text-[11px] opacity-80">· {item.impact}</span>
                    )}
                  </div>
                  <p className="text-xs opacity-90 mt-1.5 leading-relaxed">{item.detail}</p>
                </div>
              </div>
              {item.action && (
                <button
                  onClick={() => onExecuteFindingAction(item.action)}
                  disabled={busyAction}
                  className="px-4 py-2 rounded-lg bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-xs font-semibold text-white shrink-0 transition flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5 text-sky-400" />
                  {item.action.label}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
