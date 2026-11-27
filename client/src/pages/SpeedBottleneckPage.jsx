import React from 'react';
import { Gauge, Play, RefreshCw, ArrowRight, Activity, Zap, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

const GRADE_STYLE = {
  'A+': 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  A: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  B: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  C: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  D: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
  F: 'bg-rose-500/20 text-rose-300 border-rose-400/40'
};

export default function SpeedBottleneckPage({
  speed,
  speedProgress,
  speedRunning,
  speedHistory,
  bottleneck,
  bottleneckRunning,
  onRunSpeedTest,
  onRunBottleneck
}) {
  const histChartData = [...(speedHistory || [])]
    .reverse()
    .map((h) => ({
      time: new Date(h.time).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
      download: h.downloadMbps,
      upload: h.uploadMbps,
      ping: h.idlePingMs
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Gauge className="w-5 h-5 text-emerald-400" />
            Hız Testi, Bufferbloat & Darboğaz Haritası
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Sadece hızı değil, yük altında ping fırlamasını (Bufferbloat) ve yavaşlığın tam olarak hangi noktada (Wi-Fi / Modem / ISS) oluştuğunu ölçer.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onRunBottleneck}
            disabled={bottleneckRunning}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${bottleneckRunning ? 'animate-spin' : ''}`} />
            {bottleneckRunning ? 'Analiz Ediliyor...' : 'Darboğaz Testi'}
          </button>
          <button
            onClick={onRunSpeedTest}
            disabled={speedRunning}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-2 transition shadow-glow-emerald"
          >
            <Play className="w-4 h-4 fill-current" />
            {speedRunning ? 'Test Çalışıyor...' : 'Hız & Bufferbloat Testini Başlat'}
          </button>
        </div>
      </div>

      {/* Live Progress Bar during Speed Test */}
      {speedRunning && speedProgress && (
        <div className="glass-card rounded-2xl p-5 border-emerald-500/35 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-300">{speedProgress.message}</span>
            <span className="font-mono text-slate-300">%{speedProgress.progress || 0}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${speedProgress.progress || 0}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-3 text-center pt-1 font-mono">
            <div>
              <div className="text-[11px] text-slate-400">Canlı İndirme</div>
              <div className="text-lg font-bold text-sky-300">
                {speedProgress.liveDownloadMbps ?? speedProgress.downloadMbps ?? '-'} Mbps
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Canlı Yükleme</div>
              <div className="text-lg font-bold text-purple-300">
                {speedProgress.liveUploadMbps ?? '-'} Mbps
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Anlık Ping</div>
              <div className="text-lg font-bold text-amber-300">
                {speedProgress.livePingMs ?? speedProgress.idlePingMs ?? '-'} ms
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Speed & Bufferbloat Result Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-card rounded-2xl p-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-[11px] text-slate-400">İndirme (Download)</div>
              <div className="text-2xl font-bold font-mono text-sky-400 mt-1">
                {speed?.downloadMbps ?? '-'}
              </div>
              <div className="text-[11px] text-slate-500">Mbps</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-[11px] text-slate-400">Yükleme (Upload)</div>
              <div className="text-2xl font-bold font-mono text-purple-400 mt-1">
                {speed?.uploadMbps ?? '-'}
              </div>
              <div className="text-[11px] text-slate-500">Mbps</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-[11px] text-slate-400">Boşta Ping</div>
              <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                {speed?.idlePingMs ?? '-'}
              </div>
              <div className="text-[11px] text-slate-500">ms · Jitter {speed?.jitterMs ?? '-'}ms</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-[11px] text-slate-400">Paket Kaybı</div>
              <div className={`text-2xl font-bold font-mono mt-1 ${(speed?.packetLossPct || 0) > 0 ? 'text-rose-400' : 'text-white'}`}>
                %{speed?.packetLossPct ?? 0}
              </div>
              <div className="text-[11px] text-slate-500">Cloudflare Edge</div>
            </div>
          </div>

          {/* Bufferbloat Loaded Latency Comparison */}
          <div className="mt-5 p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="text-xs font-semibold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-amber-400" />
                Bufferbloat (Yük Altında Gecikme) Analizi
              </div>
              <div className="flex flex-wrap gap-4 text-xs font-mono">
                <span className="text-slate-400">Boşta: <b className="text-emerald-300">{speed?.idlePingMs ?? '-'} ms</b></span>
                <span className="text-slate-400">İndirme Yükü: <b className="text-sky-300">{speed?.downloadPingMs ?? '-'} ms</b></span>
                <span className="text-slate-400">Yükleme Yükü: <b className="text-purple-300">{speed?.uploadPingMs ?? '-'} ms</b></span>
              </div>
              {speed?.bufferbloatSummary && (
                <p className="text-xs text-slate-400 leading-relaxed">{speed.bufferbloatSummary}</p>
              )}
            </div>
            <div
              className={`w-20 h-20 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${
                GRADE_STYLE[speed?.bufferbloatGrade] || 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              <span className="text-3xl font-black font-mono">{speed?.bufferbloatGrade || '—'}</span>
              <span className="text-[10px] uppercase tracking-wider">Derece</span>
            </div>
          </div>
        </div>

        {/* Historical Speed Tests Chart */}
        <div className="lg:col-span-5 glass-card rounded-2xl p-6">
          <h3 className="text-sm font-semibold text-white mb-3">Geçmiş Hız Testleri</h3>
          {histChartData.length > 0 ? (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <LineChart data={histChartData} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                  <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0b1120', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }}
                  />
                  <Line type="monotone" dataKey="download" name="İndirme (Mbps)" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="upload" name="Yükleme (Mbps)" stroke="#a855f7" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
              Test yaptıkça zaman içindeki hız değişiminiz burada grafikleşecek.
            </div>
          )}
        </div>
      </div>

      {/* BOTTLENECK PIPELINE ("SORUN NEREDE?") */}
      <div className="glass-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              "Sorun Nerede?" Uçtan Uca Darboğaz Analizi
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              PC → Modem → ISS Santrali → İnternet zincirinin her halkasını ayrı ayrı ölçerek yavaşlığın kaynağını yakalar.
            </p>
          </div>
          {bottleneck && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                bottleneck.verdict === 'critical'
                  ? 'bg-rose-500/20 text-rose-300'
                  : bottleneck.verdict === 'warning'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {bottleneck.culprit}
            </span>
          )}
        </div>

        {bottleneck ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
              {bottleneck.stages.map((st, idx) => (
                <div key={st.id} className="relative flex items-center gap-2">
                  <div
                    className={`w-full h-full rounded-xl border p-4 ${
                      st.status === 'bad'
                        ? 'border-rose-500/45 bg-rose-500/10'
                        : st.status === 'warn'
                        ? 'border-amber-500/40 bg-amber-500/10'
                        : st.status === 'good'
                        ? 'border-emerald-500/35 bg-emerald-500/10'
                        : 'border-slate-700 bg-slate-900/70'
                    }`}
                  >
                    <div className="text-[11px] font-medium text-slate-300">{st.label}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">{st.target}</div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-xl font-bold font-mono text-white">
                        {st.avgMs !== null ? `${st.avgMs} ms` : '—'}
                      </span>
                      {st.lossPct > 0 && (
                        <span className="text-xs font-mono text-rose-400">%{st.lossPct} kayıp</span>
                      )}
                    </div>
                    {st.jitterMs !== null && (
                      <div className="text-[11px] text-slate-400 font-mono mt-1">Jitter: {st.jitterMs} ms</div>
                    )}
                  </div>
                  {idx < bottleneck.stages.length - 1 && (
                    <ArrowRight className="w-4 h-4 text-slate-600 shrink-0 hidden md:block" />
                  )}
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start gap-3">
              {bottleneck.verdict === 'healthy' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs text-slate-300 leading-relaxed">
                <b className="text-white">{bottleneck.culprit}:</b> {bottleneck.explanation}
              </div>
            </div>

            {/* Traceroute Hop Table */}
            {bottleneck.hops?.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-4">Atlama</th>
                      <th className="py-2 pr-4">Aşama</th>
                      <th className="py-2 pr-4">IP Adresi</th>
                      <th className="py-2">Ortalama Gecikme</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50 font-mono">
                    {bottleneck.hops.map((h) => (
                      <tr key={h.hop} className="hover:bg-slate-800/30">
                        <td className="py-2 pr-4 text-slate-400">#{h.hop}</td>
                        <td className="py-2 pr-4 font-sans text-slate-200">{h.stage}</td>
                        <td className="py-2 pr-4 text-sky-300">{h.ip}</td>
                        <td className="py-2 text-slate-200">
                          {h.timedOut ? <span className="text-slate-500">* (ICMP Kapalı)</span> : `${h.avgMs} ms`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            Yukarıdaki "Darboğaz Testi" butonuna basarak PC → Modem → ISS → İnternet haritanızı çıkarabilirsiniz.
          </div>
        )}
      </div>
    </div>
  );
}
