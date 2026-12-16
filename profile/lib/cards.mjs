// The nine cards. Each function returns one SVG string for the given theme.
import { Card, CW, fmtDate, fmtNum, fmtShort, hash7, icon, rng, seedOf, wrap, esc } from './core.mjs';
import { layoutWord } from './pixelfont.mjs';

// ---------------------------------------------------------------- data helpers
const LANG_CLASS = { JavaScript: 'g4', TypeScript: 'g2', Python: 'g0', HTML: 'g3', CSS: 'g1', Other: 'g5' };
const langClass = (name) => LANG_CLASS[name] || 'g5';

function levelOf(counts) {
  const nz = counts.filter((c) => c > 0).sort((a, b) => a - b);
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(nz.length * p))] ?? 1;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  return (c) => (c <= 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4);
}

function streaks(days) {
  let best = { len: 0, start: 0, end: -1 };
  let run = null;
  days.forEach((d, i) => {
    if (d.count > 0) {
      run = run ? { ...run, end: i } : { start: i, end: i };
      const len = run.end - run.start + 1;
      if (len >= best.len) best = { len, ...run };
    } else run = null;
  });
  let end = days.length - 1;
  if (end >= 0 && days[end].count === 0) end--; // today may not have a contribution yet
  let i = end;
  while (i >= 0 && days[i].count > 0) i--;
  const current = end >= 0 && days[end].count > 0 ? { len: end - i, start: i + 1, end } : { len: 0, start: 0, end: -1 };
  return { best, current };
}

function languageShares(langs) {
  const sorted = [...langs].filter((l) => l.name !== 'Other').sort((a, b) => b.size - a.size);
  const other = langs.filter((l) => l.name === 'Other').reduce((s, l) => s + l.size, 0);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((s, l) => s + l.size, 0) + other;
  const items = [...top.map((l) => ({ name: l.name, size: l.size }))];
  if (rest > 0) items.push({ name: 'Other', size: rest });
  const total = items.reduce((s, l) => s + l.size, 0) || 1;
  // largest-remainder rounding so the squares always add up to exactly 100
  const raw = items.map((l) => (l.size / total) * 100);
  const pct = raw.map(Math.floor);
  let left = 100 - pct.reduce((a, b) => a + b, 0);
  raw
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => left-- > 0 && pct[i]++);
  return items.map((l, i) => ({ ...l, pct: pct[i] })).filter((l) => l.pct > 0);
}

// ---------------------------------------------------------------- 1. header
export async function header({ cfg, theme }) {
  const card = new Card({ id: 'header', w: 1280, h: 420, theme, T: 13, title: `${cfg.fullName}, ${cfg.role}. ${cfg.location}.` });
  let b = card.frame();

  // a full-width contribution graph (7 rows) that spells the name
  const GX = 40, GY = 104, GP = 17, COLS = 71;
  const { cells, width } = layoutWord(cfg.name);
  const off = Math.floor((COLS - width) / 2);
  const isName = new Set(cells.map((c) => `${c.col + off},${c.row}`));
  const r = rng(seedOf(cfg.name + 'graph'));
  const pickLevel = (nameCell) => {
    const v = r();
    if (nameCell) return v < 0.5 ? 1 : 2;
    return v < 0.55 ? 0 : v < 0.88 ? 1 : 2;
  };
  const pos = (c, rw) => [GX + c * GP, GY + rw * GP];
  for (let c = 0; c < COLS; c++)
    for (let rw = 0; rw < 7; rw++) {
      const [x, y] = pos(c, rw);
      const lvl = pickLevel(isName.has(`${c},${rw}`));
      b += card.rect(x, y, 14, 14, { cls: 'c' + lvl, rx: 3, anim: card.anim('pop', c * 0.03 + rw * 0.012, { dur: 0.35 }) });
    }
  // name squares light up left to right, then a soft light sweeps across them
  cells.forEach(({ col, row }) => {
    const [x, y] = pos(col + off, row);
    b += card.rect(x, y, 14, 14, { cls: 'c4', rx: 3, anim: card.anim('fade', 1.9 + col * 0.035, { dur: 0.25 }) });
  });
  cells.forEach(({ col, row }) => {
    const [x, y] = pos(col + off, row);
    b += card.rect(x, y, 14, 14, { cls: 'wh', rx: 3, anim: card.anim('glow', 3.9 + col * 0.03, { dur: 0.9, max: 0.6 }), extra: 'pointer-events="none"' });
  });

  // text
  b += card.runs(GX, 68, [{ s: cfg.username, cls: 'ac', weight: 700 }, { s: ' $ ', cls: 't2' }, { s: 'whoami', cls: 'tx' }], { size: 17, anim: card.anim('rise', 0.1) });
  const roleSize = Math.min(24, Math.floor(800 / (CW * cfg.role.length)));
  b += card.text(GX, 268, cfg.role, { size: roleSize, weight: 700, anim: card.anim('rise', 2.2) });
  b += card.text(GX, 300, cfg.tagline, { size: 16, cls: 't2', anim: card.anim('rise', 2.4) });
  b += `<g class="${card.anim('rise', 2.6)}">${icon('pin', GX - 2, 322, 22)}</g>` + card.text(GX + 30, 339, cfg.location, { size: 17, cls: 't2', anim: card.anim('rise', 2.6) });
  b += `<g class="${card.anim('rise', 2.8)}"><rect class="c4 blink" x="${GX + 2}" y="361" width="12" height="12" rx="3"/></g>`;
  b += card.text(GX + 30, 372, cfg.status, { size: 17, weight: 700, cls: 'ac', anim: card.anim('rise', 2.8) });
  return card.build(b);
}

// ---------------------------------------------------------------- 2. about (git log --graph)
export async function about({ cfg, theme }) {
  const rows = cfg.about.slice(0, 5);
  const n = rows.length;
  const pitch = 62, cy0 = 142;
  const h = cy0 + (n - 1) * pitch + 52;
  const card = new Card({ id: 'about', w: 1280, h, theme, T: 12, title: 'About ' + cfg.fullName + ', as a git log' });
  let b = card.frame('~/' + cfg.username + '/about');
  b += card.runs(40, 100, [{ s: '$ ', cls: 'ac', weight: 700 }, { s: 'git log --graph --oneline', cls: 'tx' }], { size: 17, anim: card.anim('rise', 0.1) });

  const t = (i) => 0.4 + (n > 1 ? (2.0 * i) / (n - 1) : 0);
  if (n > 1) b += card.rect(62, cy0, 4, (n - 1) * pitch, { cls: 'c3', anim: card.anim('grow', 0.4, { dur: 2.0 }) });
  rows.forEach((row, i) => {
    const cy = cy0 + i * pitch;
    const d = t(i);
    b += card.rect(56, cy - 8, 16, 16, { cls: i === 0 ? 'c4' : 'c3', rx: 4, anim: card.anim('pop', d, { dur: 0.35 }) });
    const hash = hash7(row.message + row.date);
    b += card.text(100, cy + 6, hash, { size: 17, weight: 700, cls: 'ac', anim: card.anim('rise', d) });
    if (i === 0) {
      const label = '(HEAD -> main)';
      const pw = label.length * 14 * CW + 22;
      b += `<g class="${card.anim('pop', d + 0.1, { dur: 0.35 })}"><rect class="pn bd" x="186" y="${cy - 14}" width="${pw}" height="28" rx="8" stroke-width="1.2"/>` + card.text(197, cy + 5, label, { size: 14, weight: 700, cls: 'ac' }) + '</g>';
    }
    let msg = row.message;
    const maxChars = Math.floor((1240 - 348 - 120) / (17 * CW));
    if (msg.length > maxChars) msg = msg.slice(0, maxChars - 3) + '...';
    const k = msg.indexOf(': ');
    const runs = k > 0 ? [{ s: msg.slice(0, k + 1), cls: 'ac', weight: 700 }, { s: msg.slice(k + 1), cls: 'tx' }] : [{ s: msg, cls: 'tx' }];
    b += card.runs(348, cy + 6, runs, { size: 17, anim: card.anim('rise', d + 0.1) });
    b += card.text(1240, cy + 6, row.date, { size: 15, cls: 't2', anchor: 'end', anim: card.anim('rise', d + 0.15) });
  });
  return card.build(b);
}

// ---------------------------------------------------------------- 3. stack
export async function stack({ cfg, theme }) {
  const tools = cfg.stack.slice(0, 16);
  const rowsN = Math.ceil(tools.length / 8);
  const TW = 136, TH = 116, GAP = 16, X0 = 40, Y0 = 86;
  const h = Y0 + rowsN * TH + (rowsN - 1) * GAP + 40;
  const card = new Card({ id: 'stack', w: 1280, h, theme, T: 12, title: 'Tech stack: ' + tools.map((t) => t.name).join(', ') });
  let b = card.frame('~/' + cfg.username + '/stack');
  b += card.text(1240, 34, `${tools.length} tools`, { size: 14, cls: 't2', anchor: 'end' });
  tools.forEach((tool, i) => {
    const col = i % 8, row = Math.floor(i / 8);
    const x = X0 + col * (TW + GAP), y = Y0 + row * (TH + GAP);
    const d = 0.1 + i * 0.12;
    b += `<g class="${card.anim('flip', d)}">`;
    b += `<rect class="pn bd" x="${x}" y="${y}" width="${TW}" height="${TH}" rx="14" stroke-width="1.2"/>`;
    b += `<rect class="c3" x="${x + TW - 22}" y="${y + 12}" width="8" height="8" rx="2"/>`;
    b += icon(tool.icon, x + TW / 2 - 20, y + 20, 40, 'ac');
    b += card.text(x + TW / 2, y + 94, tool.name, { size: 15, weight: 700, anchor: 'middle' });
    b += '</g>';
  });
  return card.build(b);
}

// ---------------------------------------------------------------- 4. stats (towers)
export async function stats({ cfg, theme, data }) {
  const card = new Card({ id: 'stats', w: 630, h: 400, theme, T: 11, sample: data.sample, title: 'GitHub stats on a log scale' });
  let b = card.frame('~/' + cfg.username + '/stats');
  b += card.sampleTag();
  const t = data.totals;
  const items = [['commits', t.commits], ['PRs', t.pullRequests], ['issues', t.issues], ['stars', t.stars], ['repos', t.repos]];
  const max = Math.max(...items.map(([, v]) => v), 1);
  const BASE = 338, BH = 17, BG = 4, BW = 56;
  items.forEach(([label, v], i) => {
    const cx = 95 + i * 110;
    const rows = v <= 0 ? 0 : Math.max(1, Math.round((Math.log10(1 + v) / Math.log10(1 + max)) * 10));
    const base = i * 0.22;
    for (let r = 0; r < rows; r++) {
      const lvl = Math.min(4, 1 + Math.floor((r / Math.max(rows, 1)) * 4));
      const y = BASE - (r + 1) * (BH + BG) + BG;
      b += card.rect(cx - BW / 2, y, BW, BH, { cls: 'c' + (r === rows - 1 ? 4 : lvl), rx: 4, anim: card.anim('drop', base + r * 0.07, { dur: 0.45 }) });
    }
    const top = BASE - rows * (BH + BG) + BG;
    b += card.text(cx, top - 14, fmtNum(v), { size: 21, weight: 700, anchor: 'middle', anim: card.anim('rise', base + rows * 0.07 + 0.2) });
    b += card.text(cx, BASE + 28, label, { size: 14, cls: 't2', anchor: 'middle', anim: card.anim('rise', base + 0.1) });
  });
  b += `<rect class="ln" x="40" y="${BASE + 2}" width="550" height="1.5"/>`;
  b += card.text(590, 384, 'tower height: log scale', { size: 11, cls: 't2', anchor: 'end' });
  return card.build(b);
}

// ---------------------------------------------------------------- 5. languages (10 x 10)
export async function languages({ cfg, theme, data }) {
  const card = new Card({ id: 'languages', w: 630, h: 400, theme, T: 13, sample: data.sample, title: 'Top languages' });
  let b = card.frame('~/' + cfg.username + '/languages');
  b += card.sampleTag();
  const shares = languageShares(data.languages);
  const cls = [];
  shares.forEach((s) => {
    const c = langClass(s.name);
    for (let i = 0; i < s.pct; i++) cls.push(c);
  });
  const GX = 40, GY = 84, P = 28;
  for (let i = 0; i < 100; i++) {
    const x = GX + (i % 10) * P, y = GY + Math.floor(i / 10) * P;
    b += card.rect(x, y, 24, 24, { cls: cls[i] || 'c0', rx: 5, anim: card.anim('pop', 0.2 + i * 0.024, { dur: 0.3 }) });
  }
  let first = 0;
  shares.forEach((s, j) => {
    const y = 120 + j * 42;
    const d = 0.2 + first * 0.024;
    first += s.pct;
    b += card.rect(352, y - 14, 18, 18, { cls: langClass(s.name), rx: 4, anim: card.anim('pop', d) });
    b += card.text(380, y, s.name, { size: 17, anim: card.anim('rise', d) });
    b += card.text(590, y, s.pct + '%', { size: 17, weight: 700, cls: 'ac', anchor: 'end', anim: card.anim('rise', d) });
  });
  b += card.text(590, 384, 'each square is 1%', { size: 11, cls: 't2', anchor: 'end' });
  return card.build(b);
}

// ---------------------------------------------------------------- 6. streak
export async function streak({ cfg, theme, data }) {
  const days = data.calendar.days;
  const level = levelOf(days.map((d) => d.count));
  const wd0 = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const cols = Math.floor((days.length - 1 + wd0) / 7) + 1;
  const total = days.reduce((s, d) => s + d.count, 0);
  const { best, current } = streaks(days);
  const card = new Card({ id: 'streak', w: 1280, h: 346, theme, T: 14, sample: data.sample, title: `Contribution graph. ${fmtNum(total)} contributions, current streak ${current.len} days, longest streak ${best.len} days.` });
  let b = card.frame('~/' + cfg.username + '/streak');
  b += card.sampleTag();

  const X0 = 40, Y0 = 122, P = 14;
  const at = (i) => {
    const k = i + wd0;
    return [X0 + Math.floor(k / 7) * P, Y0 + (k % 7) * P];
  };
  days.forEach((d, i) => {
    const [x, y] = at(i);
    const col = Math.floor((i + wd0) / 7);
    b += card.rect(x, y, 11, 11, { cls: 'c' + level(d.count), rx: 2.5, anim: card.anim('pop', col * 0.028 + ((i + wd0) % 7) * 0.01, { dur: 0.3 }) });
  });
  // month labels
  const labels = [];
  let lastMonth = -1;
  for (let c = 0; c < cols; c++) {
    const i = Math.max(0, c * 7 - wd0);
    const m = Number(days[Math.min(i, days.length - 1)].date.slice(5, 7)) - 1;
    if (m !== lastMonth) labels.push({ c, m }), (lastMonth = m);
  }
  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  labels.forEach((l, k) => {
    if (k === 0 && labels[1] && labels[1].c - l.c < 3) return;
    b += card.text(X0 + l.c * P, Y0 - 10, MN[l.m], { size: 12, cls: 't2', anim: card.anim('rise', 0.3 + l.c * 0.028) });
  });
  // the longest streak lights up one day at a time (gold)
  if (best.len > 0) {
    const pace = Math.min(0.05, 3.2 / best.len);
    for (let i = best.start; i <= best.end; i++) {
      const [x, y] = at(i);
      b += card.rect(x - 1, y - 1, 13, 13, { cls: 'gold', rx: 3, anim: card.anim('pop', 2.6 + (i - best.start) * pace, { dur: 0.3 }) });
    }
  }
  // legend
  const LY = Y0 + 7 * P + 28;
  b += card.text(X0, LY + 10, 'Less', { size: 12, cls: 't2', anim: card.anim('rise', 1.6) });
  for (let l = 0; l < 5; l++) b += card.rect(X0 + 40 + l * 16, LY, 11, 11, { cls: 'c' + l, rx: 2.5, anim: card.anim('pop', 1.6 + l * 0.05) });
  b += card.text(X0 + 40 + 5 * 16 + 4, LY + 10, 'More', { size: 12, cls: 't2', anim: card.anim('rise', 1.6) });
  b += card.rect(X0 + 250, LY - 1, 13, 13, { cls: 'gold', rx: 3, anim: card.anim('pop', 1.8) });
  b += card.text(X0 + 272, LY + 10, 'longest streak', { size: 12, cls: 't2', anim: card.anim('rise', 1.8) });

  // numbers
  b += `<rect class="ln" x="816" y="76" width="1.5" height="236"/>`;
  const PX = 848;
  const range = (s) => (s.len > 0 ? `${fmtShort(days[s.start].date)} - ${fmtShort(days[s.end].date)}` : 'no active streak');
  const blocks = [
    ['TOTAL CONTRIBUTIONS', fmtNum(total), '', `${fmtDate(days[0].date)} - ${fmtDate(days.at(-1).date)}`, 'tx'],
    ['CURRENT STREAK', String(current.len), 'days', range(current), 'ac'],
    ['LONGEST STREAK', String(best.len), 'days', range(best), 'gold'],
  ];
  blocks.forEach(([label, num, unit, sub, cls], i) => {
    const top = 72 + i * 84, d = 0.8 + i * 0.4;
    b += card.text(PX, top + 12, label, { size: 12, cls: 't2', anim: card.anim('rise', d) });
    b += card.text(PX, top + 50, num, { size: 38, weight: 700, cls, anim: card.anim('rise', d + 0.1) });
    if (unit) b += card.text(PX + num.length * 38 * CW + 10, top + 50, unit, { size: 16, cls: 't2', anim: card.anim('rise', d + 0.1) });
    b += card.text(PX, top + 70, sub, { size: 13, cls: 't2', anim: card.anim('rise', d + 0.2) });
  });
  return card.build(b);
}

// ---------------------------------------------------------------- 7. projects
export async function projectsHead({ cfg, theme }) {
  const card = new Card({ id: 'projects', w: 1280, h: 164, theme, T: 11, title: 'Selected projects' });
  let b = card.frame('~/' + cfg.username + '/projects');
  b += card.text(40, 108, 'Selected work', { size: 34, weight: 700, anim: card.anim('rise', 0.2) });
  b += card.text(40, 138, 'Pinned repositories. Click a card to open the repo on GitHub.', { size: 16, cls: 't2', anim: card.anim('rise', 0.5) });
  for (let l = 0; l < 5; l++) b += card.rect(1240 - 5 * 30 + l * 30 + 4, 90, 22, 22, { cls: 'c' + l, rx: 5, anim: card.anim('pop', 0.4 + l * 0.12) });
  return card.build(b);
}

const ARROW = ['01111', '00011', '00101', '01001', '10000'];
export async function project({ cfg, theme, data }, p, idx) {
  const card = new Card({ id: 'project' + idx, w: 630, h: 270, theme, T: 11, title: `${p.name}: ${p.description} (${p.language})` });
  let b = card.frame();
  const nameSize = p.name.length > 24 ? 20 : 24;
  b += card.text(36, 70, p.name, { size: nameSize, weight: 700, cls: 'ac', anim: card.anim('rise', 0.15 + idx * 0.1) });
  ARROW.forEach((row, y) =>
    [...row].forEach((v, x) => v === '1' && (b += card.rect(556 + x * 8, 44 + y * 8, 6, 6, { cls: 'c3', rx: 1.5, anim: card.anim('pop', 0.2 + (x + y) * 0.05) }))),
  );
  wrap(p.description, 54).slice(0, 3).forEach((line, i) => {
    b += card.text(36, 112 + i * 26, line, { size: 16, anim: card.anim('rise', 0.45 + i * 0.12) });
  });
  let tx = 36;
  p.tags.slice(0, 3).forEach((tag, i) => {
    const w = Math.round(tag.length * 13 * CW + 26);
    const d = 1.0 + i * 0.15;
    b += `<g class="${card.anim('pop', d)}"><rect class="pn bd" x="${tx}" y="188" width="${w}" height="26" rx="13" stroke-width="1"/>` + card.text(tx + w / 2, 206, tag, { size: 13, cls: 'ac', anchor: 'middle' }) + '</g>';
    tx += w + 10;
  });
  b += `<rect class="ln" x="36" y="228" width="558" height="1.5"/>`;
  b += card.rect(36, 241, 12, 12, { cls: langClass(p.language), rx: 3, anim: card.anim('pop', 1.6) });
  b += card.text(58, 252, p.language, { size: 14, cls: 't2', anim: card.anim('rise', 1.6) });
  const repo = (data.repos || []).find((r) => r.name === p.name);
  if (repo) b += card.text(594, 252, `${fmtNum(repo.stars)} stars`, { size: 14, cls: 't2', anchor: 'end', anim: card.anim('rise', 1.8) });
  return card.build(b);
}

// ---------------------------------------------------------------- 8. links
export async function link({ cfg, theme }, l, idx) {
  const card = new Card({ id: 'link' + idx, w: 300, h: 100, theme, T: 10, title: `${l.label}: ${l.handle}` });
  let b = card.frame();
  const d = idx * 0.18;
  b += card.rect(20, 20, 60, 60, { cls: 'pn bd', rx: 14, extra: 'stroke-width="1.2"', anim: card.anim('pop', d + 0.1) });
  b += `<g class="${card.anim('fade', d + 0.3)}">${icon(l.icon, 36, 36, 28, 'ac')}</g>`;
  b += card.text(98, 47, l.label, { size: 19, weight: 700, anim: card.anim('rise', d + 0.35) });
  const maxChars = Math.floor((300 - 98 - 14) / (13 * CW));
  const handle = l.handle.length > maxChars ? l.handle.slice(0, maxChars - 3) + '...' : l.handle;
  b += card.text(98, 70, handle, { size: 13, cls: 't2', anim: card.anim('rise', d + 0.45) });
  [2, 3, 4].forEach((lv, i) => (b += card.rect(300 - 22 - i * 9, 18, 6, 6, { cls: 'c' + lv, rx: 1.5, anim: card.anim('pop', d + 0.5 + i * 0.1) })));
  return card.build(b);
}

// ---------------------------------------------------------------- 9. footer
const CHECK = ['0000001', '0000011', '1000110', '1101100', '0111000', '0010000'];
export async function footer({ cfg, theme }) {
  const card = new Card({ id: 'footer', w: 1280, h: 236, theme, T: 12, title: 'git push origin main. Everything up-to-date.' });
  let b = card.frame('~/' + cfg.username + '/push');
  const cmd = 'git push origin main';
  const S = 20, cw = S * CW;
  b += card.text(40, 108, '$', { size: S, weight: 700, cls: 'ac', anim: card.anim('fade', 0.2) });
  [...cmd].forEach((ch, i) => {
    if (ch !== ' ') b += card.text(40 + (i + 2) * cw, 108, ch, { size: S, anim: card.anim('fade', 0.4 + i * 0.05, { dur: 0.05 }) });
  });
  b += `<g class="${card.anim('fade', 1.5)}"><rect class="ac blink" x="${40 + (cmd.length + 2) * cw + 2}" y="91" width="${cw - 2}" height="22" rx="2"/></g>`;

  b += card.text(40, 156, 'Writing objects:', { size: 16, cls: 't2', anim: card.anim('rise', 1.6) });
  const N = 40;
  for (let i = 0; i < N; i++) {
    const lvl = 1 + Math.min(3, Math.floor((i / N) * 4));
    b += card.rect(250 + i * 22, 140, 18, 18, { cls: 'c' + lvl, rx: 4, anim: card.anim('pop', 1.8 + i * 0.045, { dur: 0.3 }) });
  }
  b += card.text(1240, 156, '100%', { size: 16, weight: 700, cls: 'ac', anchor: 'end', anim: card.anim('rise', 3.8) });

  CHECK.forEach((row, y) =>
    [...row].forEach((v, x) => v === '1' && (b += card.rect(40 + x * 5, 184 + y * 5, 4, 4, { cls: 'ac', rx: 1, anim: card.anim('pop', 4.2 + (x + y) * 0.04) }))),
  );
  b += card.text(86, 208, 'Everything up-to-date', { size: 22, weight: 700, cls: 'ac', anim: card.anim('rise', 4.4) });
  b += card.text(1240, 208, "Thanks for stopping by. Let's build something together.", { size: 16, cls: 't2', anchor: 'end', anim: card.anim('rise', 4.7) });
  return card.build(b);
}
