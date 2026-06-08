import React, { useState } from 'react';
import ScoreBar from './ScoreBar.jsx';
import { METRIC_LIST } from '../constants.js';

// Shows Today / Overall tabs with sorted participant cards.
// `data` is the /api/leaderboard response.
export default function Leaderboard({ data }) {
  const [tab, setTab] = useState('today');
  if (!data) return null;

  const isToday = tab === 'today';
  const sorted = [...data.participants].sort((a, b) =>
    isToday ? b.todayScore - a.todayScore : b.overallScore - a.overallScore
  );
  const anyLogged = data.participants.some(p => p.logged || p.overallScore > 0);

  return (
    <div className="leaderboard">
      <div className="day-header">Day {data.dayNumber} of 21 — {data.today}</div>
      <div className="tabs">
        <button className={isToday ? 'active' : ''} onClick={() => setTab('today')}>Today</button>
        <button className={!isToday ? 'active' : ''} onClick={() => setTab('overall')}>Overall (21 days)</button>
      </div>

      {!anyLogged && (
        <div className="empty">🔥 Be the first to log today!</div>
      )}

      {sorted.map(p => {
        const value = isToday ? p.todayScore : p.overallScore;
        const max = isToday ? data.maxDaily : data.overallMax;
        return (
          <div className="card" key={p.id}>
            <div className="card-top">
              <span className="name">{p.name}</span>
              {isToday && p.logged && <span className="logged">✓ Logged</span>}
            </div>
            <ScoreBar value={value} max={max} />
            {isToday && (
              <div className="breakdown">
                {METRIC_LIST.map(m => (
                  <span
                    key={m.key}
                    className={`chip ${p.breakdown[m.key] ? 'hit' : 'miss'} ${m.key === p.hardestMetric ? 'hardest' : ''}`}
                    title={m.label}
                  >
                    {m.emoji}{m.key === p.hardestMetric ? '⭐' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
