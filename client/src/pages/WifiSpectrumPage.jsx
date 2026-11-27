import React, { useState } from 'react';
import { Wifi, RefreshCw, Radio, Signal, Zap, CheckCircle2, AlertTriangle } from 'lucide-react';
import ChannelChart from '../components/ChannelChart.jsx';

export default function WifiSpectrumPage({ wifi, onRefresh, loading, onApplyChannel, onNavigate }) {
  const [bandFilter, setBandFilter] = useState('all');
  const active = wifi?.activeInterface;
  const analysis = wifi?.analysis;
  const networks = (wifi?.networks || []).filter((n) => bandFilter === 'all' || n.band === bandFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Radio className="w-5 h-5 text-sky-400" />
            Wi-Fi Spektrum & Kanal Yoğunluk Analizi
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Çevredeki tüm komşu Wi-Fi ağlarını tarar, 2.4 GHz / 5 GHz kanal çakışmalarını hesaplar ve en temiz kanalı önerir.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-2 transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Spektrum Taranıyor...' : 'Wi-Fi Ağı Tara'}
        </button>
      </div>

      {/* Connected Wi-Fi Hero */}
      {wifi && !wifi.available ? (
        <div className="glass-card rounded-2xl p-6 border-amber-500/30">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-white">Aktif Wi-Fi Adaptörü Algılanmadı</h3>
              <p className="text-xs text-slate-400 mt-1">
                Bilgisayarınız muhtemelen kablolu Ethernet kullanıyor veya Windows Kablosuz Otomatik Yapılandırma (WlanSvc) kapalı. Ethernet zaten parazitsiz en yüksek performansı verir!
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Bağlı Ağ (SSID)</div>
              <div className="text-lg font-bold text-white mt-1 truncate">{active?.ssid || 'Bağlı Değil'}</div>
              <div className="text-[11px] font-mono text-slate-400 mt-1">{active?.bssid || '-'}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Bant & Kanal</div>
              <div className="text-lg font-bold text-sky-300 mt-1 font-mono">
                {active?.band || '-'} · K{active?.channel || '-'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{wifi?.wifiGeneration || active?.radioType || '-'}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Sinyal Gücü</div>
              <div className="text-lg font-bold text-white mt-1 font-mono">
                %{active?.signalPercent ?? 0}{' '}
                <span className="text-xs text-slate-400">({active?.rssiDbm ?? -100} dBm)</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    (active?.signalPercent || 0) >= 75
                      ? 'bg-emerald-400'
                      : (active?.signalPercent || 0) >= 55
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${active?.signalPercent || 0}%` }}
                />
              </div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Fiziksel Link Hızı</div>
              <div className="text-lg font-bold text-emerald-300 mt-1 font-mono">
                ↓{active?.receiveRateMbps ?? 0} / ↑{active?.transmitRateMbps ?? 0} Mbps
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{active?.authentication || 'Güvenlik'}</div>
            </div>
          </div>

          {/* Recommendation Banner */}
          {analysis?.recommendation && (
            <div
              className={`rounded-2xl border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                analysis.recommendation.severity === 'good'
                  ? 'border-emerald-500/35 bg-emerald-500/10'
                  : 'border-sky-500/40 bg-sky-500/10 shadow-glow'
              }`}
            >
              <div className="flex items-start gap-3">
                {analysis.recommendation.severity === 'good' ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Zap className="w-6 h-6 text-sky-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <h3 className="font-semibold text-white text-sm">{analysis.recommendation.title}</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{analysis.recommendation.summary}</p>
                </div>
              </div>
              {analysis.recommendation.severity !== 'good' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() =>
                      onApplyChannel({
                        band: analysis.recommendation.targetBand,
                        channel: analysis.recommendation.targetChannel
                      })
                    }
                    className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Modemde Kanal {analysis.recommendation.targetChannel}'e Geç
                  </button>
                  <button
                    onClick={() => onNavigate('modem')}
                    className="px-3 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-xs text-slate-200 transition"
                  >
                    Modem Ayarları
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 2.4 GHz & 5 GHz Channel Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">2.4 GHz Kanal Çakışma Haritası</h3>
                  <p className="text-[11px] text-slate-400">
                    {analysis?.neighborCount24 ?? 0} komşu ağ · En temiz standart kanal:{' '}
                    <span className="text-emerald-400 font-mono font-semibold">Kanal {analysis?.best24?.channel ?? 1}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-slate-400">
                  <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Mevcut</span>
                  <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> En Boş</span>
                  <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" /> Yoğun</span>
                </div>
              </div>
              <ChannelChart
                channels={analysis?.channels24 || []}
                bestChannel={analysis?.best24?.channel}
                bandLabel="2.4 GHz"
              />
            </div>

            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">5 GHz Kanal Yoğunluk Haritası</h3>
                  <p className="text-[11px] text-slate-400">
                    {analysis?.neighborCount5 ?? 0} komşu ağ · En temiz non-DFS kanal:{' '}
                    <span className="text-emerald-400 font-mono font-semibold">Kanal {analysis?.best5?.channel ?? 36}</span>
                  </p>
                </div>
              </div>
              <ChannelChart
                channels={(analysis?.channels5 || []).slice(0, 14)}
                bestChannel={analysis?.best5?.channel}
                bandLabel="5 GHz"
              />
            </div>
          </div>

          {/* Neighbor Networks Table */}
          <div className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Signal className="w-4 h-4 text-sky-400" />
                Çevredeki Tüm Wi-Fi Ağları ({networks.length})
              </h3>
              <div className="flex gap-1.5">
                {['all', '2.4 GHz', '5 GHz'].map((b) => (
                  <button
                    key={b}
                    onClick={() => setBandFilter(b)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                      bandFilter === b
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                        : 'bg-slate-900/80 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {b === 'all' ? 'Tümü' : b}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-4">SSID</th>
                    <th className="py-2.5 pr-4">Bant / Kanal</th>
                    <th className="py-2.5 pr-4">Sinyal</th>
                    <th className="py-2.5 pr-4">Modem Üreticisi</th>
                    <th className="py-2.5 pr-4">BSSID (MAC)</th>
                    <th className="py-2.5">Güvenlik</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {networks.map((ap, i) => (
                    <tr
                      key={`${ap.bssid}-${i}`}
                      className={ap.isConnected ? 'bg-sky-500/10' : 'hover:bg-slate-800/35'}
                    >
                      <td className="py-2.5 pr-4 font-medium text-white">
                        <div className="flex items-center gap-2">
                          <Wifi className={`w-3.5 h-3.5 ${ap.isConnected ? 'text-sky-400' : 'text-slate-500'}`} />
                          <span>{ap.ssid}</span>
                          {ap.isConnected && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px]">Bağlı</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 font-mono">
                        <span className={ap.band === '5 GHz' ? 'text-purple-300' : 'text-amber-300'}>{ap.band}</span>
                        <span className="text-slate-400"> · K{ap.channel}</span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono">
                        <div className="flex items-center gap-2">
                          <div className="w-14 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full ${ap.signalPercent >= 70 ? 'bg-emerald-400' : ap.signalPercent >= 45 ? 'bg-amber-400' : 'bg-rose-500'}`}
                              style={{ width: `${ap.signalPercent}%` }}
                            />
                          </div>
                          <span>%{ap.signalPercent}</span>
                          <span className="text-slate-500">({ap.rssiDbm} dBm)</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">{ap.vendor}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-400">{ap.bssid}</td>
                      <td className="py-2.5 text-slate-400">{ap.authentication || '-'}</td>
                    </tr>
                  ))}
                  {networks.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Henüz Wi-Fi taraması yapılmadı veya komşu ağ bulunamadı.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
