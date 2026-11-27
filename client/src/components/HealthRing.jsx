import React from 'react';

export default function HealthRing({ score = 0, grade = 'Bekleniyor', size = 148 }) {
  const stroke = 11;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const offset = circumference - (clamped / 100) * circumference;

  const color =
    clamped >= 85
      ? '#10b981'
      : clamped >= 70
      ? '#38bdf8'
      : clamped >= 50
      ? '#f59e0b'
      : '#f43f5e';

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,0.12)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: 'stroke-dashoffset 0.8s cubic-bezier(0.22, 1, 0.36, 1)',
            filter: `drop-shadow(0 0 10px ${color}66)`
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-4xl font-bold tracking-tight text-white tabular-nums">{clamped}</span>
        <span className="mt-0.5 text-[11px] font-medium uppercase tracking-wider" style={{ color }}>
          {grade}
        </span>
      </div>
    </div>
  );
}
