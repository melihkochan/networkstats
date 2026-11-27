import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';

export default function LiveTrafficChart({ data = [], height = 220 }) {
  const safeData = data.length
    ? data
    : [{ timeLabel: '--:--:--', rxMbps: 0, txMbps: 0 }];

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={safeData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="rxGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.42} />
              <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
            </linearGradient>
            <linearGradient id="txGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#a855f7" stopOpacity={0.38} />
              <stop offset="95%" stopColor="#a855f7" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
          <XAxis
            dataKey="timeLabel"
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={26}
          />
          <YAxis
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            unit=" Mb"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0b1120',
              border: '1px solid rgba(148,163,184,0.2)',
              borderRadius: '10px',
              fontSize: '12px'
            }}
            formatter={(val, name) => [`${val} Mbps`, name === 'rxMbps' ? 'İndirme (RX)' : 'Yükleme (TX)']}
          />
          <Area
            type="monotone"
            dataKey="rxMbps"
            stroke="#38bdf8"
            strokeWidth={2}
            fill="url(#rxGrad)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="txMbps"
            stroke="#a855f7"
            strokeWidth={2}
            fill="url(#txGrad)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
