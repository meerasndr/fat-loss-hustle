import React, { useState } from 'react';
import PasswordGate from './components/PasswordGate.jsx';
import Home from './pages/Home.jsx';
import LogEntry from './pages/LogEntry.jsx';

export default function App() {
  const [view, setView] = useState('home');

  return (
    <PasswordGate>
      {view === 'home'
        ? <Home onLogClick={() => setView('log')} />
        : <LogEntry onDone={() => setView('home')} />}
    </PasswordGate>
  );
}
