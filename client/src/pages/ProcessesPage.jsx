import React, { useState } from 'react';
import { Activity, RefreshCw, AlertTriangle, Globe } from 'lucide-react';
import LiveTrafficChart from '../components/LiveTrafficChart.jsx';

export default function ProcessesPage({ processes, trafficHistory, onRefresh, loading }) {
  const [catFilter, setCatFilter] = useState('all');
  const list = (processes?.processes || []).filter((p) => catFilter === 'all' || p.category === catFilter);
  const categories = ['all', ...new Set((processes?.processes || []).map((p) => p.category))];
  const latest = trafficHistory[trafficHistory.length - 1] || { rxMbps: 0, txMbps: 0, rxKBps: 0, txKBps: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            Canlı Trafik & Uygulama Ağ İzleyici
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Bilgisayarınızda hangi uygulamanın internete aktif bağlantı açtığını ve anlık bant genişliği kullanımını gösterir.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-2 transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Bağlantıları Yenile
        </button>
      </div>

      {/* Live RX/TX Chart */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="text-sm font-semibold text-white">Anlık Bilgisayar Ağ Kullanımı</div>
          <div className="flex gap-4 text-xs font-mono">
            <span className="text-sky-400">İndirme: {latest.rxMbps} Mbps ({latest.rxKBps} KB/s)</span>
            <span className="text-purple-400">Yükleme: {latest.txMbps} Mbps ({latest.txKBps} KB/s)</span>
          </div>
        </div>
        <LiveTrafficChart data={trafficHistory} height={190} />
      </div>

      {/* Heavy Suspects Alert */}
      {processes?.heavySuspects?.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-100">
            <div className="font-semibold text-sm mb-1">Yoğun Harici Bağlantı Kuran Uygulamalar</div>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {processes.heavySuspects.map((p) => (
                <span key={p.pid} className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-amber-500/30 font-mono">
                  {p.name} ({p.externalCount} harici · {p.category})
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Per-Process Table */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-white">
            Ağ Kullanan Uygulamalar ({list.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCatFilter(c)}
                className={`px-2.5 py-1 rounded-lg text-xs transition ${
                  catFilter === c
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                {c === 'all' ? 'Tümü' : c}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4">Uygulama (PID)</th>
                <th className="py-2.5 pr-4">Kategori</th>
                <th className="py-2.5 pr-4">Harici TCP</th>
                <th className="py-2.5 pr-4">UDP</th>
                <th className="py-2.5 pr-4">RAM</th>
                <th className="py-2.5">Aktif Uzak Sunucular</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {list.map((p) => (
                <tr key={p.pid} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4">
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-[10px] font-mono text-slate-500">PID {p.pid}</div>
                  </td>
                  <td className="py-2.5 pr-4">
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      {p.category}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 font-mono">
                    <span className={p.externalCount >= 6 ? 'text-amber-300 font-bold' : 'text-sky-300'}>
                      {p.externalCount}
                    </span>
                    <span className="text-slate-500"> / {p.establishedCount}</span>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-slate-300">{p.udpCount}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-400">{p.memoryMB} MB</td>
                  <td className="py-2.5 font-mono text-[11px] text-slate-400 max-w-xs truncate">
                    {p.remoteEndpoints?.length ? (
                      <span className="inline-flex items-center gap-1">
                        <Globe className="w-3 h-3 text-slate-500 shrink-0" />
                        {p.remoteEndpoints.slice(0, 3).join(', ')}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Henüz uygulama taraması yapılmadı. "Bağlantıları Yenile" butonuna tıklayın.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
