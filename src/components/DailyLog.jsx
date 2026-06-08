import React, { useState, useEffect } from 'react';
import { METRIC_LIST } from '../constants.js';
import { getTodayLogs, submitLog, todayStr } from '../api.js';

// Checkbox form for the 9 metrics for `participant`. Pre-fills from today's
// existing log if present. Hardest metric highlighted. Upserts on submit.
export default function DailyLog({ participant, onSubmitted }) {
  const today = todayStr();
  const empty = Object.fromEntries(METRIC_LIST.map(m => [m.key, false]));
  const [values, setValues] = useState(empty);

  useEffect(() => {
    let active = true;
    getTodayLogs(today).then(logs => {
      if (!active || !logs) return;
      const mine = logs.find(l => l.participant_id === participant.id);
      if (mine) {
        setValues(Object.fromEntries(METRIC_LIST.map(m => [m.key, Boolean(mine[m.key])])));
      }
    });
    return () => { active = false; };
  }, [participant.id, today]);

  function toggle(key) {
    setValues(v => ({ ...v, [key]: !v[key] }));
  }

  async function submit() {
    await submitLog({ participantId: participant.id, logDate: today, ...values });
    onSubmitted();
  }

  return (
    <div className="dailylog">
      <h2>{participant.name} — today's log</h2>
      {METRIC_LIST.map(m => {
        const isHardest = m.key === participant.hardestMetric;
        return (
          <label key={m.key} className={`metric ${values[m.key] ? 'checked' : ''} ${isHardest ? 'hardest' : ''}`}>
            <input type="checkbox" checked={values[m.key]} onChange={() => toggle(m.key)} />
            <span className="metric-label">{m.emoji} {m.label}</span>
            {isHardest && <span className="badge">⭐ 2 pts</span>}
          </label>
        );
      })}
      <button className="submit" onClick={submit}>Save today's log</button>
    </div>
  );
}
