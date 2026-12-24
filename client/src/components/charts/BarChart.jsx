import React from 'react';

/**
 * Minimal horizontal bar chart for compact category counts.
 */
export default function BarChart({ data = [], height = 20 }) {
  const safeData = Array.isArray(data) ? data : [];
  const max = Math.max(...safeData.map((d) => Math.max(0, Number(d.value) || 0)), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} role="list">
      {safeData.map((d) => {
        const val = Math.max(0, Number(d.value) || 0);
        return (
          <div key={d.label} role="listitem">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{d.label}</span>
              <span className="df-mono" style={{ color: 'var(--text-muted)' }}>{val}</span>
            </div>
            <div style={{ height, borderRadius: 999, background: 'var(--chart-track)', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${(val / max) * 100}%`,
                  minWidth: val > 0 ? 8 : 0,
                  borderRadius: 999,
                  background: d.color,
                  transition: 'width 450ms ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
