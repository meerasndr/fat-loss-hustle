import React, { useState } from 'react';
import NewParticipantModal from './NewParticipantModal.jsx';

// Dropdown of registered participants + an "Add my name" path.
// Calls onPick(participant) when a name is chosen or created.
export default function ParticipantPicker({ participants, onPick }) {
  const [adding, setAdding] = useState(false);

  function handleChange(e) {
    const val = e.target.value;
    if (val === '__add__') { setAdding(true); return; }
    const p = participants.find(x => String(x.id) === val);
    if (p) onPick(p);
  }

  return (
    <div className="picker">
      <label>Who are you?</label>
      <select defaultValue="" onChange={handleChange}>
        <option value="" disabled>Select your name…</option>
        {participants.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        <option value="__add__">➕ Add my name…</option>
      </select>

      {adding && (
        <NewParticipantModal
          onCreated={p => { setAdding(false); onPick(p); }}
          onCancel={() => setAdding(false)}
        />
      )}
    </div>
  );
}
