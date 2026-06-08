import React from 'react';

// Reusable progress bar. value/max drive the fill width.
export default function ScoreBar({ value, max }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="scorebar">
      <div className="scorebar-fill" style={{ width: `${pct}%` }} />
      <span className="scorebar-label">{value} / {max}</span>
    </div>
  );
}
