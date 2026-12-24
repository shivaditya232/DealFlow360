import React, { useId } from 'react';

/**
 * Minimal dependency-free donut chart.
 * data: [{ label, value, color }]
 */
export default function DonutChart({ data = [], size = 144, thickness = 15, centerLabel, centerValue }) {
  const uid = useId();
  const safeData = Array.isArray(data) ? data.filter((d) => Number(d.value) > 0) : [];
  const total = safeData.reduce((s, d) => s + Number(d.value), 0) || 1;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const summary = safeData.map((d) => `${d.label}: ${d.value}`).join(', ') || 'No data';

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Distribution chart: ${summary}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--chart-track)"
          strokeWidth={thickness}
        />
        {safeData.map((d, i) => {
          const fraction = Number(d.value) / total;
          const dash = fraction * circumference;
          const el = (
            <circle
              key={`${uid}-${d.label || i}`}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={d.color}
              strokeWidth={thickness}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ transition: 'stroke-dasharray 450ms ease' }}
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      {(centerLabel != null || centerValue != null) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {centerValue != null && (
            <div className="df-mono" style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>
              {centerValue}
            </div>
          )}
          {centerLabel != null && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{centerLabel}</div>
          )}
        </div>
      )}
    </div>
  );
}
