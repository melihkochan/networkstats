import React, { useState } from 'react';
import {
  Laptop,
  Smartphone,
  Tv,
  Gamepad2,
  Cpu,
  Router,
  Server,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldAlert,
  ScanSearch,
  Check,
  Edit2
} from 'lucide-react';
import { apiRequest } from '../api.js';

function DeviceIcon({ type }) {
  const cls = 'w-4 h-4';
  if (type === 'router') return <Router className={`${cls} text-indigo-400`} />;
  if (type === 'phone') return <Smartphone className={`${cls} text-sky-400`} />;
  if (type === 'tv') return <Tv className={`${cls} text-purple-400`} />;
  if (type === 'console') return <Gamepad2 className={`${cls} text-emerald-400`} />;
  if (type === 'iot') return <Cpu className={`${cls} text-amber-400`} />;
  if (type === 'server') return <Server className={`${cls} text-cyan-400`} />;
  return <Laptop className={`${cls} text-slate-300`} />;
}

export default function DevicesPage({ lan, onRefresh, loading, onNotify }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [editingMac, setEditingMac] = useState(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [portResults, setPortResults] = useState({});
  const [portLoading, setPortLoading] = useState({});

  const devices = (lan?.devices || []).filter((d) => {
    if (filter === 'untrusted' && (d.trusted || d.isSelf || d.isGateway)) return false;
    if (filter === 'trusted' && !d.trusted) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return `${d.ip} ${d.mac} ${d.vendor} ${d.hostname} ${d.label}`.toLowerCase().includes(q);
  });

  const handleToggleTrust = async (d) => {
    const key = d.mac !== 'Bilinmiyor' ? d.mac : `ip:${d.ip}`;
    const res = await apiRequest(`/api/devices/${encodeURIComponent(key)}/meta`, {
      method: 'POST',
      body: JSON.stringify({ trusted: !d.trusted })
    });
    if (res.ok) {
      onNotify('success', `${d.label || d.ip} ${!d.trusted ? 'güvenilen cihaz olarak işaretlendi' : 'güvenilen listeden çıkarıldı'}.`);
      onRefresh(true);
    }
  };

  const handleSaveLabel = async (d) => {
    const key = d.mac !== 'Bilinmiyor' ? d.mac : `ip:${d.ip}`;
    const res = await apiRequest(`/api/devices/${encodeURIComponent(key)}/meta`, {
      method: 'POST',
      body: JSON.stringify({ label: labelDraft })
    });
    if (res.ok) {
      setEditingMac(null);
      onNotify('success', 'Cihaz adı kaydedildi.');
      onRefresh(true);
    }
  };

  const handleProbePorts = async (ip) => {
    setPortLoading((p) => ({ ...p, [ip]: true }));
    try {
      const res = await apiRequest(`/api/devices/${ip}/ports`);
      if (res.ok) {
        setPortResults((p) => ({ ...p, [ip]: res.openPorts || [] }));
      }
    } finally {
      setPortLoading((p) => ({ ...p, [ip]: false }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Laptop className="w-5 h-5 text-amber-400" />
            Ağa Bağlı Cihazlar (LAN Haritası)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Yerel ağınızdaki tüm aktif cihazları (IP, MAC, üretici marka, ping süresi) tarar ve yabancı cihazları işaretler.
          </p>
        </div>
        <button
          onClick={() => onRefresh(false)}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-2 transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Alt Ağ Taranıyor...' : 'Tüm Ağı Tara (Ping + ARP)'}
        </button>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Toplam Aktif Cihaz</div>
          <div className="text-2xl font-bold font-mono text-white mt-1">{lan?.totalCount ?? 0}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Alt Ağ (Subnet)</div>
          <div className="text-lg font-bold font-mono text-sky-300 mt-1">{lan?.subnet || '-'}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Tanımlanmamış / Dikkat</div>
          <div className={`text-2xl font-bold font-mono mt-1 ${(lan?.untrustedCount || 0) > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
            {lan?.untrustedCount ?? 0}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Yeni Tespit Edilen</div>
          <div className={`text-2xl font-bold font-mono mt-1 ${(lan?.newDeviceCount || 0) > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
            {lan?.newDeviceCount ?? 0}
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="IP, MAC, marka veya cihaz adı ara..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-sky-500 outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            {[
              { id: 'all', label: 'Tümü' },
              { id: 'untrusted', label: 'Tanımlanmamış' },
              { id: 'trusted', label: 'Güvenilen' }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  filter === f.id
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4">Cihaz</th>
                <th className="py-2.5 pr-4">IP Adresi</th>
                <th className="py-2.5 pr-4">MAC & Üretici</th>
                <th className="py-2.5 pr-4">Ping</th>
                <th className="py-2.5 pr-4">Durum</th>
                <th className="py-2.5 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {devices.map((d) => {
                const key = d.mac !== 'Bilinmiyor' ? d.mac : `ip:${d.ip}`;
                const ports = portResults[d.ip];
                return (
                  <tr key={key} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                          <DeviceIcon type={d.deviceType} />
                        </div>
                        <div>
                          {editingMac === key ? (
                            <div className="flex items-center gap-1">
                              <input
                                autoFocus
                                value={labelDraft}
                                onChange={(e) => setLabelDraft(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSaveLabel(d)}
                                className="px-2 py-0.5 rounded bg-slate-950 border border-sky-500 text-xs text-white w-36"
                              />
                              <button onClick={() => handleSaveLabel(d)} className="p-1 text-emerald-400 hover:text-emerald-300">
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-white">
                                {d.label || d.hostname || (d.isGateway ? 'Modem / Ağ Geçidi' : d.isSelf ? 'Bu Bilgisayar' : d.vendor)}
                              </span>
                              <button
                                onClick={() => {
                                  setEditingMac(key);
                                  setLabelDraft(d.label || d.hostname || '');
                                }}
                                title="Adlandır"
                                className="text-slate-500 hover:text-sky-400"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          <div className="flex gap-1.5 mt-0.5">
                            {d.isGateway && <span className="text-[10px] px-1.5 rounded bg-indigo-500/20 text-indigo-300">Modem</span>}
                            {d.isSelf && <span className="text-[10px] px-1.5 rounded bg-sky-500/20 text-sky-300">Bu PC</span>}
                            {d.isNew && <span className="text-[10px] px-1.5 rounded bg-rose-500/20 text-rose-300">Yeni!</span>}
                            {ports !== undefined && (
                              <span className="text-[10px] font-mono text-cyan-300">
                                Açık Port: {ports.length ? ports.join(', ') : 'Yok'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 font-mono text-slate-200">{d.ip}</td>
                    <td className="py-3 pr-4">
                      <div className="font-mono text-slate-300">{d.mac}</div>
                      <div className="text-[11px] text-slate-400">{d.vendor}</div>
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      {d.rttMs !== null && d.rttMs !== undefined ? (
                        <span className={d.rttMs > 20 ? 'text-amber-300' : 'text-emerald-400'}>{d.rttMs} ms</span>
                      ) : (
                        <span className="text-slate-500">ARP</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {d.trusted || d.isSelf || d.isGateway ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px]">
                          <ShieldCheck className="w-3 h-3" /> Güvenilen
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[11px]">
                          <ShieldAlert className="w-3 h-3" /> Tanımlanmamış
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => handleProbePorts(d.ip)}
                        disabled={portLoading[d.ip]}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 inline-flex items-center gap-1 transition"
                      >
                        <ScanSearch className="w-3 h-3 text-sky-400" />
                        {portLoading[d.ip] ? '...' : 'Port Tara'}
                      </button>
                      {!d.isSelf && !d.isGateway && (
                        <button
                          onClick={() => handleToggleTrust(d)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 transition"
                        >
                          {d.trusted ? 'İşareti Kaldır' : 'Güvenilir Yap'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {devices.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Henüz tarama yapılmadı veya arama kriterine uyan cihaz yok.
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
