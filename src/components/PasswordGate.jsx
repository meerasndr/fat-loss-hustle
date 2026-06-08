import React, { useState } from 'react';
import { apiFetch, setPassword } from '../api.js';

// Renders children only once a correct password is stored. Otherwise shows a
// full-screen prompt. Validates by hitting a gated endpoint.
export default function PasswordGate({ children }) {
  const [authed, setAuthed] = useState(Boolean(localStorage.getItem('challengePassword')));
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);

  if (authed) return children;

  async function submit(e) {
    e.preventDefault();
    localStorage.setItem('challengePassword', value);
    const res = await fetch('/api/participants', { headers: { 'x-challenge-password': value } });
    if (res.ok) {
      setPassword(value);
      setAuthed(true);
    } else {
      localStorage.removeItem('challengePassword');
      setError(true);
      setTimeout(() => setError(false), 600);
    }
  }

  return (
    <div className="gate">
      <form className={`gate-card ${error ? 'shake' : ''}`} onSubmit={submit}>
        <h1>💪 Fat Loss Hustle</h1>
        <p>Enter the challenge password to continue.</p>
        <input
          type="password"
          value={value}
          onChange={e => setValue(e.target.value)}
          placeholder="Password"
          autoFocus
        />
        {error && <div className="error">Incorrect password</div>}
        <button type="submit">Enter</button>
      </form>
    </div>
  );
}
