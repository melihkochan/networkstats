import React, { useState } from 'react';
import {
  Globe2,
  RefreshCw,
  MapPin,
  Gamepad2,
  AlertTriangle,
  Clock,
  Wifi,
  TrendingDown,
  Server
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid
} from 'recharts';

const PACKAGE_OPTIONS = [35, 50, 75, 100, 200, 500, 1000];

export default function RegionIntelPage({
  region,
  wifi,
  modemData,
  loading,
  onScanRegion,
  onNavigate
}) {
  const [pkgMbps, setPkgMbps] = useState(region?.packageGap?.targetPackageMbps || 100);

  const geo = region?.geo;
  const servers = region?.servers || [];
  const gap = region?.packageGap;
  const hourly = region?.hourlyCongestion || [];
  const nbWifi = region?.neighborhoodWifi;

  const reachableServers = servers.filter((s) => s.reachable);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-sky-400" />
            Bölge, Altyapı & Mahalle Yoğunluk Radarı
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            ISS çıkışınız, CGNAT durumu, Türkiye/Avrupa oyun sunucularına canlı ping dağılımı, paket hızı kaybı analizi ve çevre Wi-Fi dağılımı.
          </p>
        </div>
        <button
          onClick={() => onScanRegion(pkgMbps)}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-2 transition shadow-glow"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Bölge & Sunucular Ölçülüyor...' : 'Bölge Radarını Tara'}
        </button>
      </div>

      {/* ISP / Geo / Peering Hero Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-sky-400" /> Bölge & Çıkış IP
          </div>
          <div className="text-lg font-bold text-white mt-1 truncate">
            {geo?.ok ? `${geo.city || geo.region}, ${geo.countryCode}` : 'Taranmadı'}
          </div>
          <div className="text-[11px] font-mono text-sky-300 mt-1">{geo?.ip || '-'}</div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5 text-indigo-400" /> İnternet Sağlayıcı (ISS)
          </div>
          <div className="text-base font-bold text-white mt-1 truncate">{geo?.isp || '-'}</div>
          <div className="text-[11px] font-mono text-slate-400 mt-1">
            {geo?.asn || '-'} {gap?.cgnatDetectedFromTrace ? '· CGNAT Havuzu' : ''}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Türkiye Ort. Ping</div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
            {region?.summary?.avgTrMs != null ? `${region.summary.avgTrMs} ms` : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            En hızlı: {region?.summary?.bestServer?.name || '-'}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Avrupa (EUW / Frankfurt) Ort.</div>
          <div className="text-2xl font-bold font-mono text-purple-300 mt-1">
            {region?.summary?.avgEuMs != null ? `${region.summary.avgEuMs} ms` : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{region?.summary?.euRoutingGrade || '-'}</div>
        </div>
      </div>

      {/* "Why am I getting ~70 Mbps on a 100 Mbps plan?" Package Efficiency Analyzer */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-amber-400" />
              Paket Hızı Verimlilik Analizi (Neden Tam Hız Alamıyorum?)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Ödediğiniz internet paketini seçin; NetPulse KOCHAN gerçek hız kaybının nedenlerini çıkarsın.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {PACKAGE_OPTIONS.map((p) => (
              <button
                key={p}
                onClick={() => {
                  setPkgMbps(p);
                  onScanRegion(p);
                }}
                className={`px-2.5 py-1 rounded-lg font-mono text-xs transition ${
                  pkgMbps === p
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                {p} Mb
              </button>
            ))}
          </div>
        </div>

        {gap && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">Seçilen Paket</div>
                <div className="text-xl font-bold text-white mt-0.5">{gap.targetPackageMbps} Mbps</div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">Son Ölçülen İndirme</div>
                <div className="text-xl font-bold text-sky-400 mt-0.5">
                  {gap.measuredDownloadMbps != null ? `${gap.measuredDownloadMbps} Mbps` : 'Test Bekliyor'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">Hat Verimliliği</div>
                <div className={`text-xl font-bold mt-0.5 ${(gap.efficiencyPct || 0) >= 85 ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {gap.efficiencyPct != null ? `%${gap.efficiencyPct}` : '—'}
                </div>
              </div>
            </div>

            {gap.reasons?.length > 0 ? (
              <div className="space-y-2.5">
                {gap.reasons.map((r) => (
                  <div
                    key={r.id}
                    className={`p-3.5 rounded-xl border text-xs flex items-start gap-3 ${
                      r.severity === 'high'
                        ? 'border-rose-500/35 bg-rose-500/10 text-rose-100'
                        : r.severity === 'medium'
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                        : 'border-sky-500/30 bg-sky-500/10 text-sky-100'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-white">{r.title}</div>
                      <p className="opacity-90 mt-1 leading-relaxed">{r.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-400">
                Daha detaylı analiz için önce "Hız & Darboğaz" sekmesinden hız testi yapıp "Modem & Port" sekmesinden ZTE modem hat verilerini çekebilirsiniz.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Gaming & Regional Server Ping Radar */}
      <div className="glass-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-emerald-400" />
              Türkiye & Avrupa Sunucu / Oyun Ping Dağılımı
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Valorant, LoL, CS2, Steam, Cloudflare, Google ve Avrupa omurgalarına canlı gecikme ölçümü.
            </p>
          </div>
        </div>

        {reachableServers.length > 0 ? (
          <>
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={reachableServers} layout="vertical" margin={{ top: 0, right: 20, left: 20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.07)" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} unit=" ms" axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={175} tick={{ fill: '#cbd5e1', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148,163,184,0.06)' }}
                    contentStyle={{ backgroundColor: '#0b1120', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }}
                    formatter={(val, _n, props) => [`${val} ms (Jitter: ${props.payload.jitterMs} ms, Kayıp: %${props.payload.lossPct})`, props.payload.region]}
                  />
                  <Bar dataKey="avgMs" radius={[0, 6, 6, 0]} maxBarSize={20}>
                    {reachableServers.map((s) => (
                      <Cell
                        key={s.id}
                        fill={
                          s.quality === 'excellent'
                            ? '#10b981'
                            : s.quality === 'good'
                            ? '#38bdf8'
                            : s.quality === 'fair'
                            ? '#f59e0b'
                            : '#f43f5e'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {servers.map((s) => (
                <div key={s.id} className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{s.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {s.category} · {s.region}
                    </div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div
                      className={`text-sm font-bold ${
                        !s.reachable
                          ? 'text-slate-500'
                          : s.quality === 'excellent'
                          ? 'text-emerald-400'
                          : s.quality === 'good'
                          ? 'text-sky-400'
                          : s.quality === 'fair'
                          ? 'text-amber-300'
                          : 'text-rose-400'
                      }`}
                    >
                      {s.reachable ? `${s.avgMs} ms` : 'ICMP Kapalı'}
                    </div>
                    {s.reachable && (
                      <div className="text-[10px] text-slate-500">
                        Jitter {s.jitterMs}ms · %{s.lossPct}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            "Bölge Radarını Tara" butonuna basarak tüm Türkiye ve Avrupa sunucularına canlı ping dağılımınızı ölçün.
          </div>
        )}
      </div>

      {/* Bottom Grid: Hourly Neighborhood Congestion + Surrounding Wi-Fi Vendor Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Hourly Peak-Hour Congestion */}
        <div className="glass-card rounded-2xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            Saatlik Mahalle Santral Yoğunluğu
          </h3>
          <p className="text-xs text-slate-400">
            Farklı saatlerde yaptığınız hız testleri saatlik dilimlerde biriktirilir; akşam yoğunluğunda (20:00–23:00) hız düşüşünü kanıtlar.
          </p>
          {hourly.length > 0 ? (
            <div style={{ width: '100%', height: 195 }}>
              <ResponsiveContainer>
                <BarChart data={hourly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} unit=" Mb" axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0b1120', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }}
                    formatter={(v, n) => [n === 'avgDownload' ? `${v} Mbps` : `${v} ms`, n === 'avgDownload' ? 'Ort. İndirme' : 'Ort. Ping']}
                  />
                  <Bar dataKey="avgDownload" fill="#38bdf8" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
              Hız testleri yaptıkça günün saatlerine göre mahalle hız grafiğiniz burada oluşacaktır.
            </div>
          )}
        </div>

        {/* Neighborhood Wi-Fi & Modem Distribution */}
        <div className="glass-card rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Wifi className="w-4 h-4 text-purple-400" />
              Çevre Wi-Fi & Modem Dağılımı
            </h3>
            <button onClick={() => onNavigate('wifi')} className="text-xs text-sky-400 hover:text-sky-300">
              Spektruma Git →
            </button>
          </div>

          {nbWifi && nbWifi.totalObserved > 0 ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 font-mono text-center">
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-sans text-slate-400">Toplam Yayın</div>
                  <div className="text-lg font-bold text-white">{nbWifi.totalObserved}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-sans text-slate-400">2.4 GHz</div>
                  <div className="text-lg font-bold text-amber-300">{nbWifi.count24}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-sans text-slate-400">5 GHz</div>
                  <div className="text-lg font-bold text-purple-300">{nbWifi.count5}</div>
                </div>
              </div>
              <div className="space-y-2">
                {nbWifi.vendorDistribution.map((v) => (
                  <div key={v.vendor} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">{v.vendor}</span>
                      <span className="font-mono text-slate-400">
                        {v.count} ağ (%{v.pct})
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-purple-400 rounded-full" style={{ width: `${v.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5 text-xs text-slate-300">
              <div className="font-semibold text-white">Masaüstü Ethernet Modu Algılandı</div>
              <p className="text-slate-400 leading-relaxed">
                Bu bilgisayarda kablosuz Wi-Fi kartı takılı olmadığı için Windows komşu Wi-Fi yayınlarını doğrudan havadan tarayamaz.
              </p>
              {modemData?.wifiRadios?.length > 0 ? (
                <div className="pt-2 border-t border-slate-800 space-y-1">
                  <div className="text-emerald-400 font-semibold">Modeminizden Okunan Wi-Fi Kanalları:</div>
                  {modemData.wifiRadios.map((r) => (
                    <div key={r.id} className="font-mono text-sky-300">
                      • {r.band}: Kanal {r.channel}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sky-300">
                  İpucu: <b>Modem & Port</b> sekmesinden modem arayüzüne bağlanarak kendi modeminizin aktif 2.4 GHz / 5 GHz kanallarını ve bağlı Wi-Fi cihazlarını doğrudan çekebilir veya bir USB Wi-Fi adaptörü / laptop ile mahalledeki tüm komşu kanalları görebilirsiniz.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
