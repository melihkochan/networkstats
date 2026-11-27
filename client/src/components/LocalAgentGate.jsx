import React from 'react';
import { Download, RefreshCw, Shield, Lock, CheckCircle2, Sparkles } from 'lucide-react';

export default function LocalAgentGate({
  featureName,
  description,
  checking,
  onRecheck
}) {
  return (
    <div className="glass-card rounded-2xl p-8 max-w-3xl mx-auto border-sky-500/30 shadow-glow space-y-6">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center shrink-0">
          <Lock className="w-6 h-6 text-sky-400" />
        </div>
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/30">
            Tam Güç Modu Gerekli
          </span>
          <h2 className="text-xl font-bold text-white mt-2">{featureName}</h2>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            {description} Tarayıcı güvenlik kuralları gereği hiçbir web sitesi evinizdeki modeme, Wi-Fi kartınıza veya yerel cihazlarınıza doğrudan erişemez. Küçük <b>Kochan NetPulse Yerel Ajanı</b> bilgisayarınızda çalıştırdığınız anda bu sayfa otomatik olarak aktifleşir!
          </p>
        </div>
      </div>

      {/* 3 Simple Steps */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5">
          <div className="font-mono text-sky-400 font-bold">ADIM 1</div>
          <div className="font-semibold text-white">Yerel Ajanı İndir</div>
          <p className="text-slate-400">Aşağıdaki butondan küçük <code className="text-sky-300">.bat</code> başlatıcısını indirin.</p>
        </div>
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5">
          <div className="font-mono text-sky-400 font-bold">ADIM 2</div>
          <div className="font-semibold text-white">Çift Tıklayıp Aç</div>
          <p className="text-slate-400">Gerekli parçaları otomatik kurar ve <code className="text-emerald-300">127.0.0.1:3845</code> köprüsünü açar.</p>
        </div>
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5">
          <div className="font-mono text-emerald-400 font-bold">ADIM 3</div>
          <div className="font-semibold text-white">Otomatik Bağlanır</div>
          <p className="text-slate-400">Bu web sayfası yerel ajanı otomatik algılar ve tüm 9 sekmeyi anında açar!</p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <a
          href="/Kochan-NetPulse-Ajan.bat"
          download="Kochan-NetPulse-Ajan.bat"
          className="px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs flex items-center gap-2 transition shadow-glow"
        >
          <Download className="w-4 h-4" />
          Kochan-NetPulse-Ajan.bat İndir (Windows)
        </a>
        <button
          onClick={onRecheck}
          disabled={checking}
          className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center gap-2 transition"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Kontrol Ediliyor...' : 'Yerel Ajanı Şimdi Algıla'}
        </button>
      </div>

      {/* Privacy & Open-source reassurance */}
      <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-emerald-400" /> %100 Açık Kaynak (GitHub)
        </span>
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Sadece 127.0.0.1 üzerinde çalışır
        </span>
        <span className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-sky-400" /> Hız, Bufferbloat, Bölge Radarı ve Ağ Doktoru ajansız da çalışır!
        </span>
      </div>
    </div>
  );
}
