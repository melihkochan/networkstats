import React, { useState } from 'react';
import {
  Zap,
  Globe,
  RefreshCw,
  CheckCircle2,
  RotateCcw,
  Wrench,
  Sliders,
  Trash2,
  History
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { apiRequest } from '../api.js';

export default function OptimizerPage({
  appState,
  onDnsUpdated,
  onTcpUpdated,
  onMtuUpdated,
  onActionLogsUpdated,
  onNotify
}) {
  const { dns, tcpAudit, mtu, system, actionLogs } = appState;
  const [dnsLoading, setDnsLoading] = useState(false);
  const [mtuLoading, setMtuLoading] = useState(false);
  const [busy, setBusy] = useState('');

  const handleBenchmarkDns = async () => {
    setDnsLoading(true);
    try {
      const res = await apiRequest('/api/dns/benchmark', { method: 'POST' });
      if (res.dns) onDnsUpdated(res.dns, res.diagnostics);
    } finally {
      setDnsLoading(false);
    }
  };

  const handleApplyDns = async (primaryDns, secondaryDns, name) => {
    setBusy(`dns:${primaryDns}`);
    try {
      const res = await apiRequest('/api/optimize/dns', {
        method: 'POST',
        body: JSON.stringify({ primaryDns, secondaryDns })
      });
      if (res.actionLogs) onActionLogsUpdated(res.actionLogs);
      if (res.ok) onNotify('success', `${name} (${primaryDns}) başarıyla uygulandı!`);
      else onNotify('error', res.error || 'DNS uygulanamadı');
    } finally {
      setBusy('');
    }
  };

  const handleRestoreDns = async () => {
    setBusy('dns_restore');
    try {
      const res = await apiRequest('/api/optimize/dns/restore', { method: 'POST', body: '{}' });
      if (res.actionLogs) onActionLogsUpdated(res.actionLogs);
      if (res.ok) onNotify('success', res.message);
      else onNotify('error', res.error);
    } finally {
      setBusy('');
    }
  };

  const handleFlush = async () => {
    setBusy('flush');
    try {
      const res = await apiRequest('/api/optimize/flush', { method: 'POST' });
      if (res.actionLogs) onActionLogsUpdated(res.actionLogs);
      onNotify(res.ok ? 'success' : 'error', res.message);
    } finally {
      setBusy('');
    }
  };

  const handleDiscoverMtu = async () => {
    setMtuLoading(true);
    try {
      const res = await apiRequest('/api/optimize/mtu/discover', { method: 'POST', body: '{}' });
      onMtuUpdated(res);
      if (!res.ok) onNotify('error', res.error);
    } finally {
      setMtuLoading(false);
    }
  };

  const handleApplyMtu = async (val) => {
    setBusy('mtu_apply');
    try {
      const res = await apiRequest('/api/optimize/mtu/apply', {
        method: 'POST',
        body: JSON.stringify({ mtu: val })
      });
      if (res.actionLogs) onActionLogsUpdated(res.actionLogs);
      onNotify(res.ok ? 'success' : 'error', res.message || res.error);
    } finally {
      setBusy('');
    }
  };

  const handleTcpAudit = async () => {
    setBusy('tcp_audit');
    try {
      const res = await apiRequest('/api/optimize/tcp');
      onTcpUpdated(res);
    } finally {
      setBusy('');
    }
  };

  const handleTcpOptimize = async () => {
    setBusy('tcp_apply');
    try {
      const res = await apiRequest('/api/optimize/tcp/apply', { method: 'POST' });
      if (res.tcpAudit) onTcpUpdated(res.tcpAudit);
      if (res.actionLogs) onActionLogsUpdated(res.actionLogs);
      onNotify(res.ok ? 'success' : 'error', res.message || res.error);
    } finally {
      setBusy('');
    }
  };

  const dnsChart = (dns?.results || []).filter((r) => r.reachable);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-sky-400" />
            Tek Tık Windows Ağ Optimizasyonu & DNS Hız Testi
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            En hızlı DNS sunucusunu test edip tek tıkla uygulayın, optimal MTU değerini bulun ve Windows TCP yığınını güvenli şekilde optimize edin.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleFlush}
            disabled={busy === 'flush'}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-white flex items-center gap-1.5 transition"
          >
            <Trash2 className="w-3.5 h-3.5 text-sky-400" />
            DNS Önbelleğini Temizle
          </button>
          <button
            onClick={handleRestoreDns}
            disabled={busy === 'dns_restore'}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-300 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            DNS Otomatiğe (DHCP) Dön
          </button>
        </div>
      </div>

      {/* DNS Benchmark Section */}
      <div className="glass-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-400" />
              DNS Hız Karşılaştırması
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Aktif DNS: <span className="font-mono text-slate-200">{system?.primary?.dnsServers?.join(', ') || 'Otomatik'}</span>
            </p>
          </div>
          <button
            onClick={handleBenchmarkDns}
            disabled={dnsLoading}
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dnsLoading ? 'animate-spin' : ''}`} />
            {dnsLoading ? 'Ölçülüyor...' : 'DNS Hız Testi Yap'}
          </button>
        </div>

        {dnsChart.length > 0 && (
          <div style={{ width: '100%', height: 210 }}>
            <ResponsiveContainer>
              <BarChart data={dnsChart} layout="vertical" margin={{ top: 0, right: 20, left: 20, bottom: 0 }}>
                <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} unit=" ms" axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={145} tick={{ fill: '#cbd5e1', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.06)' }}
                  contentStyle={{ backgroundColor: '#0b1120', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v) => [`${v} ms`, 'Ortalama Yanıt']}
                />
                <Bar dataKey="avgMs" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {dnsChart.map((entry, idx) => (
                    <Cell key={entry.id} fill={idx === 0 ? '#10b981' : entry.isCurrent ? '#38bdf8' : '#475569'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {(dns?.results || []).map((r, idx) => (
            <div
              key={r.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                idx === 0 && r.reachable
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : r.isCurrent
                  ? 'border-sky-500/35 bg-sky-500/10'
                  : 'border-slate-800 bg-slate-950/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                    {r.name}
                    {idx === 0 && r.reachable && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">En Hızlı</span>
                    )}
                    {r.isCurrent && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">Aktif</span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {r.primary}{r.secondary ? ` · ${r.secondary}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{r.tag}</div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-lg font-bold text-white">{r.reachable ? `${r.avgMs}` : '—'}</div>
                  <div className="text-[10px] text-slate-400">{r.reachable ? 'ms ort.' : 'Erişilemedi'}</div>
                </div>
              </div>
              {r.reachable && !r.isCurrent && (
                <button
                  onClick={() => handleApplyDns(r.primary, r.secondary, r.name)}
                  disabled={busy === `dns:${r.primary}`}
                  className="w-full py-2 rounded-lg bg-slate-900 hover:bg-sky-500 hover:text-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 transition"
                >
                  {busy === `dns:${r.primary}` ? 'Uygulanıyor...' : 'Tek Tıkla Uygula'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* MTU Discovery + TCP Stack Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Optimal MTU Card */}
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-purple-400" />
                Optimal MTU Bulucu (Paket Parçalanma Testi)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                PPPoE / VDSL / Fiber hatlarda paket bölünmesini önleyen en ideal MTU değerini bulur.
              </p>
            </div>
            <button
              onClick={handleDiscoverMtu}
              disabled={mtuLoading}
              className="px-3.5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 disabled:opacity-60 text-white font-semibold text-xs transition shrink-0"
            >
              {mtuLoading ? 'Taranıyor...' : 'MTU Bul'}
            </button>
          </div>

          {mtu?.ok ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Mevcut MTU</div>
                  <div className="text-xl font-bold text-slate-200 mt-0.5">{mtu.currentMtu}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-purple-500/30">
                  <div className="text-[11px] text-slate-400">Optimal MTU</div>
                  <div className="text-xl font-bold text-emerald-400 mt-0.5">{mtu.optimalMtu}</div>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{mtu.recommendation}</p>
              {mtu.needsAdjustment && (
                <button
                  onClick={() => handleApplyMtu(mtu.optimalMtu)}
                  disabled={busy === 'mtu_apply'}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
                >
                  Tek Tıkla MTU {mtu.optimalMtu} Uygula
                </button>
              )}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
              "MTU Bul" butonuna basarak 1.1.1.1 üzerinden gerçek parçalanmasız maksimum paket boyutunu ölçün.
            </div>
          )}
        </div>

        {/* Windows TCP Stack Audit */}
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-emerald-400" />
                Windows TCP Yığını & Performans Denetimi
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Receive Window Auto-Tuning, RSS ve RSC ayarlarını denetler.
              </p>
            </div>
            <button
              onClick={handleTcpAudit}
              disabled={busy === 'tcp_audit'}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition"
            >
              Denetle
            </button>
          </div>

          {tcpAudit?.summary ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">TCP Auto-Tuning</div>
                  <div className="font-mono font-semibold text-white mt-0.5">{tcpAudit.summary.autoTuning}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Receive-Side Scaling (RSS)</div>
                  <div className="font-mono font-semibold text-white mt-0.5">{tcpAudit.summary.rss}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Segment Coalescing (RSC)</div>
                  <div className="font-mono font-semibold text-white mt-0.5">{tcpAudit.summary.rsc}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">ECN Capability</div>
                  <div className="font-mono font-semibold text-white mt-0.5">{tcpAudit.summary.ecn}</div>
                </div>
              </div>
              <button
                onClick={handleTcpOptimize}
                disabled={busy === 'tcp_apply'}
                className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition"
              >
                <Zap className="w-4 h-4" />
                {busy === 'tcp_apply' ? 'Uygulanıyor...' : 'Güvenli TCP Performans Optimizasyonunu Uygula'}
              </button>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
              TCP parametrelerini görmek için "Denetle" veya Tam Tarama çalıştırın.
            </div>
          )}
        </div>
      </div>

      {/* Audit Log */}
      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
          <History className="w-4 h-4 text-slate-400" />
          Son Uygulanan İşlemler ({actionLogs?.length || 0})
        </h3>
        <div className="space-y-1.5 max-h-52 overflow-y-auto">
          {(actionLogs || []).slice(0, 15).map((log) => (
            <div
              key={log.id}
              className="flex items-center justify-between gap-3 text-xs py-2 px-3 rounded-lg bg-slate-950/60 border border-slate-800/70"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    log.status === 'success' ? 'text-emerald-400' : log.status === 'warning' ? 'text-amber-400' : 'text-rose-400'
                  }`}
                />
                <span className="font-medium text-slate-200 truncate">{log.action}</span>
                {log.detail && <span className="text-slate-500 truncate hidden md:inline">— {log.detail}</span>}
              </div>
              <span className="font-mono text-[10px] text-slate-500 shrink-0">
                {new Date(log.time).toLocaleTimeString('tr-TR')}
              </span>
            </div>
          ))}
          {(!actionLogs || actionLogs.length === 0) && (
            <div className="text-xs text-slate-500 py-4 text-center">Henüz bir optimizasyon işlemi uygulanmadı.</div>
          )}
        </div>
      </div>
    </div>
  );
}
