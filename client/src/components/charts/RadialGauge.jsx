import React from 'react';

/**
 * Semi-circular gauge for blended risk score on Approval Detail.
 */
export default function RadialGauge({ fraction = 0, color, size = 128, label, value }) {
  const numeric = Number(fraction);
  const clamped = Number.isFinite(numeric) ? Math.min(1, Math.max(0, numeric)) : 0;
  const radius = size / 2 - 10;
  const circumference = Math.PI * radius;
  const dash = clamped * circumference;

  return (
    <div style={{ position: 'relative', width: size, height: size / 2 + 14 }}>
      <svg
        width={size}
        height={size / 2 + 14}
        viewBox={`0 0 ${size} ${size / 2 + 14}`}
        role="img"
        aria-label={`${label || 'Gauge'}: ${value ?? 0}`}
      >
        <path
          d={`M 10 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 10} ${size / 2}`}
          fill="none"
          stroke="var(--chart-track)"
          strokeWidth={10}
          strokeLinecap="round"
        />
        {clamped > 0 && (
          <path
            d={`M 10 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 10} ${size / 2}`}
            fill="none"
            stroke={color}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            style={{ transition: 'stroke-dasharray 450ms ease' }}
          />
        )}
      </svg>
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, textAlign: 'center' }}>
        <div className="df-mono" style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>
          {value ?? '0'}
        </div>
        {label && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>}
      </div>
    </div>
  );
}
