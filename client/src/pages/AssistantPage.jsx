import React, { useState } from 'react';
import { Sparkles, Send, Download, Zap, Bot, User } from 'lucide-react';
import { apiRequest } from '../api.js';

const QUICK_PROMPTS = [
  "Neden 100 Mbps yerine ~70 Mbps alıyorum?",
  "Wi-Fi'mı ne yavaşlatıyor? Tam özet çıkar",
  'Hangi Wi-Fi kanalına geçmeliyim?',
  'Neden pingim yükseliyor / oyunlarda lag var?',
  'Ağda kimler bağlı, yabancı biri var mı?',
  'Modem, CGNAT ve port durumum ne?',
  'En hızlı DNS hangisi?'
];

function renderMarkdownLite(text) {
  return text.split('\n').map((line, idx) => {
    const html = line
      .replace(/\*\*(.+?)\*\*/g, '<strong class="text-white font-semibold">$1</strong>')
      .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-slate-900 text-sky-300 font-mono text-[11px]">$1</code>');
    return (
      <div
        key={idx}
        className={line.trim() === '' ? 'h-2' : 'leading-relaxed'}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  });
}

export default function AssistantPage({ onExecuteFindingAction, onAskQuestion, onExportReport }) {
  const [messages, setMessages] = useState([
    {
      role: 'bot',
      text: 'Merhaba! Ben **Kochan NetPulse Akıllı Ağ Doktoru**. Ağınızdan toplanan tüm canlı verileri (Wi-Fi kanalları, bağlı cihazlar, modem, UPnP/CGNAT, hız, Bufferbloat, bölge/oyun ping radarı, DNS ve darboğaz testleri) analiz edip size net çözümler sunarım.\n\nAşağıdaki hazır sorulardan birine tıklayabilir veya kendi sorunuzu yazabilirsiniz.'
    }
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);

  const ask = async (q) => {
    const text = (q || input).trim();
    if (!text) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setThinking(true);
    try {
      const res = onAskQuestion
        ? await onAskQuestion(text)
        : await apiRequest('/api/assistant/ask', {
            method: 'POST',
            body: JSON.stringify({ question: text })
          });
      setMessages((prev) => [
        ...prev,
        {
          role: 'bot',
          text: res.answer || 'Yanıt oluşturulamadı.',
          findings: res.relatedFindings || []
        }
      ]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-sky-400" />
            Akıllı Ağ Doktoru & Teşhis Asistanı
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Toplanan tüm canlı ağ telemetrisine dayanarak sorunları Türkçe yorumlar ve doğrudan uygulanabilir çözümler önerir.
          </p>
        </div>
        <button
          onClick={onExportReport}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-sky-300 flex items-center gap-2 transition"
        >
          <Download className="w-4 h-4" />
          Tam Raporu İndir (JSON)
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => ask(p)}
            disabled={thinking}
            className="px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-sky-500/20 border border-slate-700 hover:border-sky-400/40 text-xs text-slate-200 transition"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Chat Box */}
      <div className="glass-card rounded-2xl p-5 flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'bot' && (
                <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-sky-400" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs ${
                  m.role === 'user'
                    ? 'bg-sky-500 text-slate-950 font-medium'
                    : 'bg-slate-950/80 border border-slate-800 text-slate-300'
                }`}
              >
                {m.role === 'user' ? m.text : renderMarkdownLite(m.text)}
                {m.findings?.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800 flex flex-wrap gap-2">
                    {m.findings
                      .filter((f) => f.action)
                      .map((f) => (
                        <button
                          key={f.id}
                          onClick={() => onExecuteFindingAction(f.action)}
                          className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 font-semibold text-[11px] flex items-center gap-1.5 transition"
                        >
                          <Zap className="w-3 h-3" />
                          {f.action.label}
                        </button>
                      ))}
                  </div>
                )}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-slate-300" />
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
          className="mt-4 pt-3 border-t border-slate-800 flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ağınızla ilgili herhangi bir soru sorun... (Örn: Pingim neden yüksek?)"
            className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-sky-500 outline-none"
          />
          <button
            type="submit"
            disabled={thinking || !input.trim()}
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition"
          >
            <Send className="w-3.5 h-3.5" />
            Sor
          </button>
        </form>
      </div>
    </div>
  );
}
