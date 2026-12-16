// Reads public data from the GitHub GraphQL API and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN. Without one it prints a message and exits cleanly (the cards then use sample data).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/core.mjs';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set, so nothing was fetched. Cards will be drawn with sample data.');
  process.exit(0);
}
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile/config.json'), 'utf8'));
const login = cfg.username;

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.errors) {
    throw new Error(`GitHub API error (${res.status}): ${JSON.stringify(json.errors || json.message || json)}`);
  }
  return json.data;
}

// 1. account, repositories (stars + language sizes), follower count
const repoQuery = `query($login:String!,$after:String){
  user(login:$login){
    createdAt
    followers{ totalCount }
    allRepos: repositories(ownerAffiliations:OWNER, privacy:PUBLIC){ totalCount }
    repositories(first:100, after:$after, ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC, orderBy:{field:STARGAZERS, direction:DESC}){
      pageInfo{ hasNextPage endCursor }
      nodes{
        name url stargazerCount forkCount
        primaryLanguage{ name }
        languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name } } }
      }
    }
  }
}`;
let after = null, user = null;
const repos = [];
do {
  const d = await gql(repoQuery, { login, after });
  user ||= d.user;
  repos.push(...d.user.repositories.nodes);
  after = d.user.repositories.pageInfo.hasNextPage ? d.user.repositories.pageInfo.endCursor : null;
} while (after);

const langSize = new Map();
for (const r of repos) for (const e of r.languages.edges) langSize.set(e.node.name, (langSize.get(e.node.name) || 0) + e.size);
const languages = [...langSize].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size);

// 2. lifetime commit / PR / issue totals, one calendar year at a time (the API allows at most one year per request)
const now = new Date();
const startYear = new Date(user.createdAt).getUTCFullYear();
const fields = 'totalCommitContributions totalPullRequestContributions totalIssueContributions';
let yearBlocks = '';
for (let y = startYear; y <= now.getUTCFullYear(); y++) {
  const to = y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`;
  yearBlocks += `y${y}: contributionsCollection(from:"${y}-01-01T00:00:00Z", to:"${to}"){ ${fields} }\n`;
}
const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 364)).toISOString();
const contribQuery = `query($login:String!){
  user(login:$login){
    ${yearBlocks}
    last: contributionsCollection(from:"${from}", to:"${now.toISOString()}"){
      contributionCalendar{ weeks{ contributionDays{ date contributionCount } } }
    }
  }
}`;
const c = (await gql(contribQuery, { login })).user;
const totals = { commits: 0, pullRequests: 0, issues: 0 };
for (const [k, v] of Object.entries(c)) {
  if (!/^y\d{4}$/.test(k)) continue;
  totals.commits += v.totalCommitContributions;
  totals.pullRequests += v.totalPullRequestContributions;
  totals.issues += v.totalIssueContributions;
}
const days = new Map();
for (const w of c.last.contributionCalendar.weeks) for (const d of w.contributionDays) days.set(d.date, d.contributionCount);
const calendarDays = [...days].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date));

const out = {
  fetchedAt: now.toISOString(),
  login,
  followers: user.followers.totalCount,
  totals: { ...totals, stars: repos.reduce((s, r) => s + r.stargazerCount, 0), repos: user.allRepos.totalCount },
  calendar: { days: calendarDays },
  languages,
  repos: repos.map((r) => ({ name: r.name, url: r.url, stars: r.stargazerCount, forks: r.forkCount, language: r.primaryLanguage?.name || null })),
};
const file = path.join(ROOT, 'profile/data/github.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(`Saved ${path.relative(ROOT, file)}: ${out.totals.commits} commits, ${out.totals.pullRequests} PRs, ${out.totals.issues} issues, ${out.totals.stars} stars, ${out.totals.repos} repos, ${calendarDays.length} days.`);
