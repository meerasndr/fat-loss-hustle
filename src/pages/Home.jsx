import React, { useEffect, useState } from 'react';
import Leaderboard from '../components/Leaderboard.jsx';
import { getLeaderboard, todayStr } from '../api.js';

export default function Home({ onLogClick }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    getLeaderboard(todayStr()).then(setData);
  }, []);

  return (
    <div className="page">
      <Leaderboard data={data} />
      <button className="fab" onClick={onLogClick}>📝 Log my day</button>
    </div>
  );
}
