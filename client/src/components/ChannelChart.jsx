import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from 'recharts';

export default function ChannelChart({ channels = [], bestChannel, height = 220, bandLabel = '2.4 GHz' }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart data={channels} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
          <XAxis
            dataKey="channel"
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `K${v}`}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            unit="%"
          />
          <Tooltip
            cursor={{ fill: 'rgba(148,163,184,0.06)' }}
            contentStyle={{
              backgroundColor: '#0b1120',
              border: '1px solid rgba(148,163,184,0.2)',
              borderRadius: '10px',
              fontSize: '12px'
            }}
            labelFormatter={(ch) => `${bandLabel} — Kanal ${ch}`}
            formatter={(val, _name, props) => {
              const p = props.payload;
              const tags = [];
              if (p.isCurrent) tags.push('Mevcut Kanal');
              if (p.channel === bestChannel) tags.push('Önerilen En Temiz');
              if (p.directCount) tags.push(`${p.directCount} doğrudan ağ`);
              if (p.overlapCount) tags.push(`${p.overlapCount} çakışan komşu`);
              return [`%${val} Parazit${tags.length ? ` (${tags.join(', ')})` : ''}`, 'Yoğunluk'];
            }}
          />
          <Bar dataKey="interferenceScore" radius={[6, 6, 0, 0]} maxBarSize={32}>
            {channels.map((entry) => {
              let fill = '#334155';
              if (entry.isCurrent) fill = '#38bdf8';
              else if (entry.channel === bestChannel) fill = '#10b981';
              else if (entry.interferenceScore >= 65) fill = '#f43f5e';
              else if (entry.interferenceScore >= 35) fill = '#f59e0b';
              else fill = '#475569';
              return <Cell key={entry.channel} fill={fill} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
