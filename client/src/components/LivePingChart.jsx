import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';

export default function LivePingChart({ data = [], height = 185 }) {
  const safeData = data.length
    ? data
    : [{ timeLabel: '--:--:--', modemMs: 0, internetMs: 0 }];

  const spikes = data.filter((d) => d.spike).length;
  const drops = data.filter((d) => d.dropped).length;
  const latest = data[data.length - 1] || {};

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-3">
          <span className="text-emerald-400">
            Modem: {latest.modemMs !== null && latest.modemMs !== undefined ? `${latest.modemMs} ms` : '-'}
          </span>
          <span className="text-amber-300">
            İnternet (1.1.1.1): {latest.internetMs !== null && latest.internetMs !== undefined ? `${latest.internetMs} ms` : '-'}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className={`px-2 py-0.5 rounded ${spikes > 0 ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-900 text-slate-400'}`}>
            Spike: {spikes}
          </span>
          <span className={`px-2 py-0.5 rounded ${drops > 0 ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-900 text-slate-400'}`}>
            Kayıp: {drops}
          </span>
        </div>
      </div>
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer>
          <LineChart data={safeData} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
            <XAxis
              dataKey="timeLabel"
              tick={{ fill: '#64748b', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              tick={{ fill: '#64748b', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              unit="ms"
            />
            <ReferenceLine y={45} stroke="rgba(244,63,94,0.35)" strokeDasharray="4 4" />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0b1120',
                border: '1px solid rgba(148,163,184,0.2)',
                borderRadius: '10px',
                fontSize: '12px'
              }}
              formatter={(val, name) => [
                val === null ? 'Kayıp!' : `${val} ms`,
                name === 'modemMs' ? 'Modem (Yerel)' : 'İnternet (1.1.1.1)'
              ]}
            />
            <Line
              type="monotone"
              dataKey="internetMs"
              stroke="#fbbf24"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="modemMs"
              stroke="#10b981"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
