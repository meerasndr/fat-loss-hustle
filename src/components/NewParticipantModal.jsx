import React, { useState } from 'react';
import { METRIC_LIST } from '../constants.js';
import { createParticipant } from '../api.js';

// Captures a new name + their immutable hardest metric, then creates them.
// Calls onCreated(participant) on success.
export default function NewParticipantModal({ initialName = '', onCreated, onCancel }) {
  const [name, setName] = useState(initialName);
  const [hardest, setHardest] = useState('protein');
  const [error, setError] = useState('');

  async function save() {
    if (!name.trim()) { setError('Name required'); return; }
    const res = await createParticipant(name.trim(), hardest);
    if (res && res.id) {
      onCreated(res);
    } else {
      setError(res?.error || 'Could not create participant');
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h2>Add your name</h2>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" autoFocus />
        <label>Pick your hardest challenge (worth 2 pts ⭐):</label>
        <select value={hardest} onChange={e => setHardest(e.target.value)}>
          {METRIC_LIST.map(m => <option key={m.key} value={m.key}>{m.emoji} {m.label}</option>)}
        </select>
        {error && <div className="error">{error}</div>}
        <div className="modal-actions">
          <button onClick={onCancel} className="secondary">Cancel</button>
          <button onClick={save}>Save & continue</button>
        </div>
      </div>
    </div>
  );
}
