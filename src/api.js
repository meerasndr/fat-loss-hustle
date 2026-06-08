function getPassword() {
  return localStorage.getItem('challengePassword');
}

export function setPassword(value) {
  localStorage.setItem('challengePassword', value);
}

export async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-challenge-password': getPassword() || '',
      ...options.headers,
    },
  });
  if (res.status === 401) {
    localStorage.removeItem('challengePassword');
    window.location.reload();
    return null;
  }
  return res.json();
}

export const getParticipants = () => apiFetch('/api/participants');
export const createParticipant = (name, hardestMetric) =>
  apiFetch('/api/participants', { method: 'POST', body: JSON.stringify({ name, hardestMetric }) });
export const getLeaderboard = (today) => apiFetch(`/api/leaderboard?today=${today}`);
export const getTodayLogs = (today) => apiFetch(`/api/logs/today?today=${today}`);
export const submitLog = (payload) =>
  apiFetch('/api/logs', { method: 'POST', body: JSON.stringify(payload) });

// Local date as 'YYYY-MM-DD' in the user's timezone (not UTC).
export function todayStr() {
  const d = new Date();
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d - tzOffset).toISOString().slice(0, 10);
}
