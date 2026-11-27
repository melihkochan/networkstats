import React, { useState, useEffect } from 'react';
import {
  Router,
  RefreshCw,
  Lock,
  ExternalLink,
  Plus,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  Zap,
  CheckCircle2,
  Eye,
  EyeOff,
  Server,
  Edit3
} from 'lucide-react';
import { apiRequest } from '../api.js';

const PORT_PRESETS = [
  { label: 'Minecraft', port: 25565, proto: 'TCP', desc: 'Minecraft Server' },
  { label: 'CS2 / Source', port: 27015, proto: 'UDP', desc: 'CS2 Game Server' },
  { label: 'Web HTTP', port: 80, proto: 'TCP', desc: 'Web Server HTTP' },
  { label: 'Web HTTPS', port: 443, proto: 'TCP', desc: 'Web Server HTTPS' },
  { label: 'SSH', port: 22, proto: 'TCP', desc: 'SSH Remote' },
  { label: 'Uzak Masaüstü', port: 3389, proto: 'TCP', desc: 'Windows RDP' },
  { label: 'WireGuard VPN', port: 51820, proto: 'UDP', desc: 'WireGuard VPN' }
];

export default function ModemControlPage({
  appState,
  onDetectModem,
  onModemDataUpdated,
  onUpnpUpdated,
  onNotify,
  loading
}) {
  const { modem, modemData, upnp, system, wifi, modemCatalog } = appState;
  const catalog = modem?.catalog || modemCatalog || [];
  const localIp = system?.primary?.ipv4?.[0] || '';

  // Manual modem selector state (shown automatically if detection couldn't identify model!)
  const [showManualPicker, setShowManualPicker] = useState(false);
  const [pickBrandId, setPickBrandId] = useState(modem?.brandId || 'zte');
  const [pickModel, setPickModel] = useState(modem?.model || '');
  const [pickIsp, setPickIsp] = useState(modem?.isp || '');

  // Direct modem login credentials
  const [host, setHost] = useState(modem?.adminUrl || (modem?.gatewayIp ? `http://${modem.gatewayIp}` : 'http://192.168.1.1'));
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [adapter, setAdapter] = useState('auto');
  const [remember, setRemember] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');

  // Quick channel change
  const [targetBand, setTargetBand] = useState('2.4 GHz');
  const [targetChannel, setTargetChannel] = useState(String(wifi?.analysis?.best24?.channel || 1));
  const [applyingChannel, setApplyingChannel] = useState(false);

  // UPnP Port Forwarding Form
  const [extPort, setExtPort] = useState('');
  const [intPort, setIntPort] = useState('');
  const [proto, setProto] = useState('TCP');
  const [targetIp, setTargetIp] = useState(localIp);
  const [portDesc, setPortDesc] = useState('NetPulse Port');
  const [portBusy, setPortBusy] = useState(false);

  useEffect(() => {
    if (modem?.adminUrl) setHost(modem.adminUrl);
    else if (modem?.gatewayIp) setHost(`http://${modem.gatewayIp}`);
    if (modem?.brandId && modem.brandId !== 'unknown') setPickBrandId(modem.brandId);
    if (modem?.model) setPickModel(modem.model);
  }, [modem?.adminUrl, modem?.gatewayIp, modem?.brandId, modem?.model]);

  useEffect(() => {
    if (localIp && !targetIp) setTargetIp(localIp);
  }, [localIp]);

  useEffect(() => {
    if (targetBand === '5 GHz' && wifi?.analysis?.best5?.channel) {
      setTargetChannel(String(wifi.analysis.best5.channel));
    } else if (targetBand === '2.4 GHz' && wifi?.analysis?.best24?.channel) {
      setTargetChannel(String(wifi.analysis.best24.channel));
    }
  }, [targetBand, wifi?.analysis]);

  const handleSaveManualModem = async (e) => {
    e.preventDefault();
    const cat = catalog.find((c) => c.id === pickBrandId);
    const res = await apiRequest('/api/modem/profile', {
      method: 'POST',
      body: JSON.stringify({
        gatewayIp: modem?.gatewayIp || system?.primary?.gateways?.[0] || '192.168.1.1',
        brandId: pickBrandId,
        brand: cat?.brand || pickBrandId,
        model: pickModel,
        isp: pickIsp,
        adminUrl: host
      })
    });
    if (res.ok) {
      setShowManualPicker(false);
      onNotify('success', `Modem profili kaydedildi: ${res.profile.brand} ${res.profile.model}`);
      onDetectModem();
    }
  };

  const handleConnectModem = async (e) => {
    e.preventDefault();
    setConnecting(true);
    setConnectError('');
    try {
      const res = await apiRequest('/api/modem/connect', {
        method: 'POST',
        body: JSON.stringify({ host, username, password, adapter, remember })
      });
      if (res.ok) {
        onModemDataUpdated(res);
        onNotify('success', `Modem arayüzüne bağlanıldı (${res.adapterUsed}) ve veriler çekildi!`);
      } else {
        setConnectError(res.error || 'Bağlantı kurulamadı');
        if (res.screenshotDataUrl) onModemDataUpdated(res);
        onNotify('error', res.error || 'Modem bağlantısı başarısız');
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleApplyChannel = async () => {
    setApplyingChannel(true);
    try {
      const res = await apiRequest('/api/modem/wifi-channel', {
        method: 'POST',
        body: JSON.stringify({
          host,
          username,
          password: password || undefined,
          band: targetBand,
          channel: Number(targetChannel),
          adapter
        })
      });
      if (res.ok) {
        onNotify('success', res.message || `Kanal ${targetChannel} uygulandı!`);
      } else {
        onNotify('warning', res.error || 'Otomatik kanal uygulanamadı');
      }
    } finally {
      setApplyingChannel(false);
    }
  };

  const handleAddPort = async (e) => {
    e.preventDefault();
    setPortBusy(true);
    try {
      const res = await apiRequest('/api/upnp/port', {
        method: 'POST',
        body: JSON.stringify({
          externalPort: Number(extPort),
          internalPort: Number(intPort || extPort),
          internalClient: targetIp || localIp,
          protocol: proto,
          description: portDesc
        })
      });
      if (res.ok) {
        onNotify('success', res.message);
        if (res.upnp) onUpnpUpdated(res.upnp);
        setExtPort('');
        setIntPort('');
      } else {
        onNotify('error', res.error);
      }
    } finally {
      setPortBusy(false);
    }
  };

  const handleDeletePort = async (pm) => {
    setPortBusy(true);
    try {
      const res = await apiRequest('/api/upnp/port', {
        method: 'DELETE',
        body: JSON.stringify({ externalPort: pm.externalPort, protocol: pm.protocol })
      });
      if (res.ok) {
        onNotify('success', res.message);
        if (res.upnp) onUpnpUpdated(res.upnp);
      } else {
        onNotify('error', res.error);
      }
    } finally {
      setPortBusy(false);
    }
  };

  const selectedCatalog = catalog.find((c) => c.id === pickBrandId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Router className="w-5 h-5 text-indigo-400" />
            Modem Otomatik Algılama, Arayüz Bağlantısı & Port Yönetimi
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Modeminizi otomatik tanır; arayüz kullanıcı adı ve şifrenizle doğrudan bağlanıp hat değerlerini, cihazları ve Wi-Fi ayarlarını çeker.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowManualPicker((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Modemi Manuel Seç
          </button>
          <button
            onClick={onDetectModem}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-semibold text-xs flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Modemi Tara & Algıla
          </button>
        </div>
      </div>

      {/* Auto-Detected Modem Card */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <Router className="w-6 h-6 text-indigo-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-white">
                  {modem ? `${modem.brand} ${modem.model || ''}`.trim() : 'Modem Henüz Taranmadı'}
                </h3>
                {modem && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                      modem.confidence === 'high' || modem.confidence === 'user_confirmed'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : modem.confidence === 'medium'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {modem.confidence === 'user_confirmed'
                      ? 'Kullanıcı Doğruladı'
                      : modem.confidence === 'high'
                      ? 'Otomatik Algılandı'
                      : modem.confidence === 'medium'
                      ? 'Kısmi Algılama'
                      : 'Model Onayı Gerekli'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-mono text-slate-400 mt-1.5">
                <span>IP: <b className="text-slate-200">{modem?.gatewayIp || system?.primary?.gateways?.[0] || '-'}</b></span>
                <span>MAC: <b className="text-slate-200">{modem?.gatewayMac || '-'}</b></span>
                <span>Üretici: <b className="text-slate-200">{modem?.macVendor || '-'}</b></span>
                <span>Açık Portlar: <b className="text-sky-300">{modem?.openPorts?.join(', ') || '-'}</b></span>
              </div>
              {modem?.signals?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {modem.signals.map((sig, idx) => (
                    <span key={idx} className="text-[11px] px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300">
                      {sig}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {modem?.adminUrl && (
            <a
              href={modem.adminUrl}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-sky-300 flex items-center gap-2 shrink-0 self-start"
            >
              Tarayıcıda Aç ({modem.adminUrl})
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {/* Automatic Fallback Question when Modem Cannot Be Identified */}
        {(modem?.needsUserConfirmation || showManualPicker) && (
          <form onSubmit={handleSaveManualModem} className="mt-5 pt-5 border-t border-slate-800 space-y-4">
            <div className="flex items-start gap-2.5 text-amber-300 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {modem?.needsUserConfirmation
                  ? 'Modem modeli ağ imzalarından kesin olarak çözülemedi. Aşağıdan modem markanızı seçerseniz en uygun bağlantı adaptörünü otomatik ayarlayalım:'
                  : 'Modem marka / model profilinizi buradan özelleştirebilirsiniz:'}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Modem Markası</label>
                <select
                  value={pickBrandId}
                  onChange={(e) => setPickBrandId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {catalog.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.brand} ({c.ispHint})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Model (İsteğe Bağlı)</label>
                <input
                  list="modem-models-list"
                  value={pickModel}
                  onChange={(e) => setPickModel(e.target.value)}
                  placeholder="Örn: ZXHN H298A, HG8245X6..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <datalist id="modem-models-list">
                  {(selectedCatalog?.models || []).map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">İnternet Sağlayıcı (ISS)</label>
                <input
                  value={pickIsp}
                  onChange={(e) => setPickIsp(e.target.value)}
                  placeholder="Türk Telekom, Superonline, TurkNet..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
                >
                  Modemi Kaydet
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* DIRECT MODEM ADMIN LOGIN & DATA EXTRACTION */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-sky-400" />
              Modem Arayüzüne Doğrudan Bağlan
            </h3>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              %100 Yerel & AES-256
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Modeminizin arkasındaki veya belirlediğiniz arayüz kullanıcı adı ve şifresini girin. NetPulse doğrudan modeme giriş yapıp hat değerlerini (SNR, zayıflama, fiber güç), bağlı cihazları ve ayarları çeker.
          </p>

          <form onSubmit={handleConnectModem} className="space-y-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Modem Adresi</label>
              <input
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="http://192.168.1.1"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Kullanıcı Adı</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Arayüz Şifresi</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={modem?.hasSavedCredentials ? '•••••• (Kayıtlı)' : 'Modem şifresi'}
                    className="w-full px-3 py-2 pr-9 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Bağlantı Motoru</label>
              <select
                value={adapter}
                onChange={(e) => setAdapter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="auto">Otomatik (En Uygun Adaptör)</option>
                <option value="zte_hseries">ZTE H-Serisi (ZXHN H168A / H298A / H3600 / F660)</option>
                <option value="universal_cdp">Evrensel Akıllı Tarayıcı Motoru (TP-Link, Huawei, Zyxel, Asus...)</option>
                <option value="keenetic_rci">Keenetic RCI Native API</option>
                <option value="zyxel_dal">Zyxel DAL JSON API</option>
                <option value="openwrt_ubus">OpenWrt LuCI / uBUS API</option>
                <option value="mikrotik_rest">MikroTik RouterOS REST API</option>
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                Not: ZTE modemler aynı anda tek oturuma izin verir — tarayıcınızda modem paneli açıksa önce çıkış yapın.
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950"
              />
              Giriş bilgilerini bu bilgisayarda şifreli olarak hatırla
            </label>

            {connectError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200">
                {connectError}
              </div>
            )}

            <button
              type="submit"
              disabled={connecting}
              className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition shadow-glow"
            >
              <RefreshCw className={`w-4 h-4 ${connecting ? 'animate-spin' : ''}`} />
              {connecting ? 'Modeme Giriş Yapılıyor & Veriler Çekiliyor...' : 'Modeme Bağlan & Tüm Verileri Çek'}
            </button>
          </form>

          {/* 1-Click Wi-Fi Channel Push to Modem */}
          <div className="pt-4 border-t border-slate-800 space-y-2.5">
            <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Tek Tık Modem Wi-Fi Kanalı Değiştir
            </h4>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={targetBand}
                onChange={(e) => setTargetBand(e.target.value)}
                className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="2.4 GHz">2.4 GHz</option>
                <option value="5 GHz">5 GHz</option>
              </select>
              <input
                type="number"
                min={1}
                max={165}
                value={targetChannel}
                onChange={(e) => setTargetChannel(e.target.value)}
                className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white"
              />
              <button
                type="button"
                onClick={handleApplyChannel}
                disabled={applyingChannel}
                className="py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-xs transition"
              >
                {applyingChannel ? '...' : 'Uygula'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Spektrum analizine göre önerilen: 2.4G K{wifi?.analysis?.best24?.channel ?? 1} · 5G K{wifi?.analysis?.best5?.channel ?? 36}
            </p>
          </div>
        </div>

        {/* Extracted Live Modem Telemetry Panel */}
        <div className="xl:col-span-7 glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-400" />
              Modemden Çekilen Canlı Veriler & Hat Değerleri
            </h3>
            {modemData?.adapterUsed && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-sky-300">
                {modemData.adapterUsed}
              </span>
            )}
          </div>

          {!modemData ? (
            <div className="py-14 text-center space-y-2 border border-dashed border-slate-800 rounded-xl">
              <Router className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm text-slate-300 font-medium">Modem oturumu henüz başlatılmadı</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Soldaki panelden modem kullanıcı adı ve şifrenizi girerek VDSL/Fiber SNR Margin, hat zayıflaması, maksimum ulaşılabilir hız, modem ekran görüntüsü ve bağlı cihaz listesini çekebilirsiniz.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* System & Line Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {modemData.system?.model && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Model / Panel</div>
                    <div className="text-xs font-semibold text-white mt-0.5 truncate">{modemData.system.model}</div>
                  </div>
                )}
                {modemData.lineStats?.downRateMbps != null && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Hat Hızı (İndirme)</div>
                    <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">{modemData.lineStats.downRateMbps} Mbps</div>
                  </div>
                )}
                {modemData.lineStats?.maxDownRateMbps != null && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Maks. Ulaşılabilir Hız</div>
                    <div className="text-sm font-bold font-mono text-sky-400 mt-0.5">{modemData.lineStats.maxDownRateMbps} Mbps</div>
                  </div>
                )}
                {modemData.lineStats?.snrDownDb != null && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">SNR Margin</div>
                    <div className={`text-sm font-bold font-mono mt-0.5 ${modemData.lineStats.snrDownDb < 8 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {modemData.lineStats.snrDownDb} dB
                    </div>
                  </div>
                )}
                {modemData.lineStats?.attenDownDb != null && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Hat Zayıflaması</div>
                    <div className="text-sm font-bold font-mono text-amber-300 mt-0.5">{modemData.lineStats.attenDownDb} dB</div>
                  </div>
                )}
                {modemData.lineStats?.opticalRxDbm != null && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Fiber Optik Güç (RX)</div>
                    <div className="text-sm font-bold font-mono text-purple-300 mt-0.5">{modemData.lineStats.opticalRxDbm} dBm</div>
                  </div>
                )}
                {modemData.lineStats?.wanIp && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">WAN IP</div>
                    <div className="text-xs font-bold font-mono text-white mt-0.5">{modemData.lineStats.wanIp}</div>
                  </div>
                )}
                {modemData.system?.cpuLoadPercent != null && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Modem CPU</div>
                    <div className="text-sm font-bold font-mono text-sky-300 mt-0.5">%{modemData.system.cpuLoadPercent}</div>
                  </div>
                )}
                {(modemData.wifiRadios || []).map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-950/70 border border-sky-500/25">
                    <div className="text-[11px] text-slate-400">Modem Wi-Fi ({r.band})</div>
                    <div className="text-sm font-bold font-mono text-sky-300 mt-0.5">Kanal {r.channel}</div>
                  </div>
                ))}
              </div>

              {/* Extra discovered metrics list */}
              {modemData.extractedMetrics?.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {modemData.extractedMetrics.slice(0, 10).map((m, i) => (
                    <div key={i} className="px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-800/80 flex justify-between text-xs gap-2">
                      <span className="text-slate-400">{m.label}</span>
                      <span className="font-mono text-slate-200 text-right">{m.value}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Execution Logs */}
              {modemData.logs?.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300 space-y-1">
                  {modemData.logs.map((l, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{l}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Live Modem Dashboard Screenshot Preview (from Universal Edge CDP Engine!) */}
              {modemData.screenshotDataUrl && (
                <div>
                  <div className="text-xs font-medium text-slate-300 mb-2">Canlı Modem Paneli Görüntüsü</div>
                  <img
                    src={modemData.screenshotDataUrl}
                    alt="Modem panel önizleme"
                    className="w-full rounded-xl border border-slate-700 max-h-72 object-cover object-top"
                  />
                </div>
              )}

              {/* Modem Clients Table (if native adapter returned them) */}
              {modemData.clients?.length > 0 && (
                <div className="overflow-x-auto max-h-56">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2">Cihaz</th>
                        <th className="py-2">IP</th>
                        <th className="py-2">MAC</th>
                        <th className="py-2">Bağlantı</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {modemData.clients.slice(0, 20).map((c, i) => (
                        <tr key={i}>
                          <td className="py-1.5 text-white">{c.name}</td>
                          <td className="py-1.5 font-mono text-slate-300">{c.ip}</td>
                          <td className="py-1.5 font-mono text-slate-400">{c.mac}</td>
                          <td className="py-1.5 text-sky-300">{c.interface}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* UPnP 1-CLICK PORT FORWARDING MANAGER */}
      <div className="glass-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Tek Tık Port Yönlendirme (UPnP IGD)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Oyun sunucuları, uzak erişim veya yerel servisler için modeme tek tıkla port açıp kapatın.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            {upnp?.externalIp && (
              <span className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200">
                WAN IP: {upnp.externalIp}
              </span>
            )}
            {upnp?.natType && (
              <span
                className={`px-3 py-1 rounded-lg font-semibold ${
                  upnp.natType === 'PUBLIC'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}
              >
                {upnp.natType === 'PUBLIC' ? 'Gerçek Public IP (Port Açılabilir)' : `${upnp.natType} Algılandı`}
              </span>
            )}
          </div>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap gap-2">
          {PORT_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setExtPort(String(p.port));
                setIntPort(String(p.port));
                setProto(p.proto);
                setPortDesc(p.desc);
                if (!targetIp && localIp) setTargetIp(localIp);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-300 hover:text-white transition"
            >
              + {p.label} <span className="font-mono text-sky-400">({p.proto}/{p.port})</span>
            </button>
          ))}
        </div>

        {/* Add Port Form */}
        <form onSubmit={handleAddPort} className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <input
            type="number"
            required
            placeholder="Dış Port (Örn: 25565)"
            value={extPort}
            onChange={(e) => setExtPort(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
          />
          <input
            type="number"
            placeholder="İç Port (Aynı)"
            value={intPort}
            onChange={(e) => setIntPort(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
          />
          <select
            value={proto}
            onChange={(e) => setProto(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          >
            <option value="TCP">TCP</option>
            <option value="UDP">UDP</option>
          </select>
          <input
            required
            placeholder="Hedef Yerel IP"
            value={targetIp}
            onChange={(e) => setTargetIp(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
          />
          <input
            placeholder="Açıklama"
            value={portDesc}
            onChange={(e) => setPortDesc(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <button
            type="submit"
            disabled={portBusy}
            className="py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" />
            Port Aç
          </button>
        </form>

        {/* Active UPnP Mappings Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4">Protokol</th>
                <th className="py-2 pr-4">Dış Port</th>
                <th className="py-2 pr-4">Hedef Cihaz : İç Port</th>
                <th className="py-2 pr-4">Açıklama</th>
                <th className="py-2 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(upnp?.portMappings || []).map((pm, idx) => (
                <tr key={`${pm.protocol}-${pm.externalPort}-${idx}`} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-mono text-sky-300">{pm.protocol}</td>
                  <td className="py-2.5 pr-4 font-mono font-bold text-white">{pm.externalPort}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-300">
                    {pm.internalClient}:{pm.internalPort}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300">{pm.description || '-'}</td>
                  <td className="py-2.5 text-right">
                    <button
                      onClick={() => handleDeletePort(pm)}
                      disabled={portBusy}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 inline-flex items-center gap-1 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Sil
                    </button>
                  </td>
                </tr>
              ))}
              {(!upnp?.portMappings || upnp.portMappings.length === 0) && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    {upnp?.enabled
                      ? 'Şu an açık UPnP port yönlendirme kuralı yok.'
                      : 'UPnP IGD algılanmadı veya modemde kapalı. Modem ayarlarından UPnP açarak tek tık port yönetimini aktifleştirebilirsiniz.'}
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
