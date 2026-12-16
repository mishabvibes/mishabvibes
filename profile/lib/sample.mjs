// Stand-in data for when nothing has been fetched yet. Every card that uses it shows a "Sample data" label.
import { rng } from './core.mjs';

export function sampleData(now = new Date()) {
  const r = rng(1337);
  const days = [];
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let mood = 0.6;
  for (let i = 364; i >= 0; i--) {
    const dt = new Date(end - i * 864e5);
    if (i % 9 === 0) mood = 0.25 + r() * 0.7; // busy and quiet stretches
    const wd = dt.getUTCDay();
    const p = (wd === 0 || wd === 6 ? 0.55 : 1) * mood;
    const count = r() < p ? 1 + Math.floor(Math.pow(r(), 2) * 11) : 0;
    days.push({ date: dt.toISOString().slice(0, 10), count });
  }
  return {
    sample: true,
    login: 'sample',
    totals: { commits: 1486, pullRequests: 112, issues: 38, stars: 52, repos: 24 },
    calendar: { days },
    languages: [
      { name: 'JavaScript', size: 41 },
      { name: 'TypeScript', size: 23 },
      { name: 'Python', size: 17 },
      { name: 'HTML', size: 8 },
      { name: 'CSS', size: 6 },
      { name: 'Other', size: 5 },
    ],
    repos: [],
  };
}
