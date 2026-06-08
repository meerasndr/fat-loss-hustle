import React, { useEffect, useState } from 'react';
import ParticipantPicker from '../components/ParticipantPicker.jsx';
import DailyLog from '../components/DailyLog.jsx';
import { getParticipants } from '../api.js';

export default function LogEntry({ onDone }) {
  const [participants, setParticipants] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    getParticipants().then(ps => setParticipants(ps || []));
  }, []);

  return (
    <div className="page">
      <button className="back" onClick={onDone}>← Leaderboard</button>
      {!selected ? (
        <ParticipantPicker participants={participants} onPick={setSelected} />
      ) : (
        <DailyLog participant={selected} onSubmitted={onDone} />
      )}
    </div>
  );
}
