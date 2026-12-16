// Shared building blocks: theme, font subsetting, icons and the loop-animation engine.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');

// ---------- small utilities ----------
export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function seedOf(str) {
  let h = 2166136261;
  for (const c of String(str)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash7 = (s) => (seedOf(s) ^ Math.imul(seedOf(s + '#'), 2654435761)).toString(16).replace('-', '').padStart(8, '0').slice(0, 7);

const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
/** n colours interpolated along a list of anchor colours */
export function ramp(anchors, n) {
  const rgb = anchors.map(hex2rgb);
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * (rgb.length - 1);
    const k = Math.min(Math.floor(t), rgb.length - 2);
    const f = t - k;
    return rgb2hex(rgb[k].map((v, j) => v + (rgb[k + 1][j] - v) * f));
  });
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};
export const fmtShort = (iso) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};
export const fmtNum = (n) => Number(n).toLocaleString('en-US');

export function wrap(text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if ((line + ' ' + word).trim().length > max) {
      lines.push(line.trim());
      line = word;
    } else line += ' ' + word;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

// ---------- fonts ----------
const FONT_DIR = path.join(ROOT, 'node_modules/@fontsource/jetbrains-mono/files');
const fontSource = {
  400: fs.readFileSync(path.join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2')),
  700: fs.readFileSync(path.join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2')),
};
const fontCache = new Map();
async function subsetBase64(weight, chars) {
  const key = weight + ':' + chars;
  if (!fontCache.has(key)) {
    const out = await subsetFont(fontSource[weight], chars, { targetFormat: 'woff2' });
    fontCache.set(key, Buffer.from(out).toString('base64'));
  }
  return fontCache.get(key);
}
/** JetBrains Mono advance width is 0.6 em */
export const CW = 0.6;

// ---------- icons ----------
const LINE_ICONS = {
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v6M8 7.5v.01M12 17v-6M12 14a3 3 0 0 1 6 0v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  pin: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  code: '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
};
/** Draws an icon in a size x size box at x,y. `fillCls` colours brand logos, `strokeCls` colours line icons. */
export function icon(key, x, y, size, cls = 'ac') {
  const s = (size / 24).toFixed(4);
  if (LINE_ICONS[key]) {
    return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="sk-${cls}">${LINE_ICONS[key]}</g>`;
  }
  const si = simpleIcons[key];
  if (!si) {
    // simple-icons does not have this logo: fall back to a plain line icon
    return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="sk-${cls}">${LINE_ICONS.code}</g>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${s})"><path class="${cls}" d="${si.path}"/></g>`;
}

// ---------- themes ----------
export function makeTheme(config, mode) {
  const t = config.theme[mode];
  return { mode, ...t, shades: ramp(t.photo, 7) };
}

// ---------- the card ----------
const STEP = 0.04; // delay bucket in seconds
const CLEAR_FROM = 90; // % of the loop where the card starts clearing
const CLEAR_TO = 93.5;

export class Card {
  /**
   * @param {object} o  id, w, h, theme, T (loop seconds, 10-14), title (for aria), sample (bool)
   */
  constructor({ id, w, h, theme, T = 12, title = '', sample = false }) {
    Object.assign(this, { id, w, h, theme, T, title, sample });
    this.used = { 400: new Set(), 700: new Set() };
    this.kf = new Map();
    this.parts = [];
  }

  add(s) {
    this.parts.push(s);
    return this;
  }
  reg(weight, s) {
    for (const ch of String(s)) this.used[weight].add(ch);
  }

  // ----- primitives -----
  text(x, y, s, { size = 16, weight = 400, cls = 'tx', anchor = 'start', anim = '' } = {}) {
    this.reg(weight, s);
    return `<text class="f ${cls}${anim ? ' ' + anim : ''}" x="${x}" y="${y}" font-size="${size}"${weight === 700 ? ' font-weight="700"' : ''}${
      anchor !== 'start' ? ` text-anchor="${anchor}"` : ''
    } xml:space="preserve">${esc(s)}</text>`;
  }
  /** one text line made of several styled runs: [{s, cls, weight}] */
  runs(x, y, runs, { size = 16, anim = '' } = {}) {
    runs.forEach((r) => this.reg(r.weight === 700 ? 700 : 400, r.s));
    const inner = runs
      .map((r) => `<tspan class="${r.cls || 'tx'}"${r.weight === 700 ? ' font-weight="700"' : ''}>${esc(r.s)}</tspan>`)
      .join('');
    return `<text class="f${anim ? ' ' + anim : ''}" x="${x}" y="${y}" font-size="${size}" xml:space="preserve">${inner}</text>`;
  }
  rect(x, y, w, h, { cls = '', rx = 0, anim = '', extra = '' } = {}) {
    return `<rect class="${(cls + ' ' + anim).trim()}" x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}${extra ? ' ' + extra : ''}/>`;
  }

  /** card background, border, optional terminal-style title bar */
  frame(title) {
    const { w, h } = this;
    let s = `<rect class="bg bd" x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="18"/>`;
    if (title) {
      const sq = [2, 3, 4];
      s += sq.map((l, i) => `<rect class="c${l}" x="${30 + i * 16}" y="24" width="10" height="10" rx="2.5"/>`).join('');
      s += this.text(106, 34, title, { size: 14, cls: 't2' });
      s += `<rect class="ln" x="0.75" y="56" width="${w - 1.5}" height="1.5"/>`;
    }
    return s;
  }
  sampleTag(x = this.w - 28, y = 34) {
    if (!this.sample) return '';
    const label = 'Sample data';
    const wpx = label.length * 11 * CW + 28;
    this.reg(400, label);
    return (
      `<rect class="pn bd" x="${x - wpx}" y="${y - 17}" width="${wpx}" height="24" rx="6" stroke-width="1"/>` +
      `<text class="f gold" x="${x - wpx / 2}" y="${y}" font-size="11" text-anchor="middle">${label}</text>`
    );
  }

  // ----- animation engine -----
  // Every animated element gets a keyframe set baked for its own delay, so all elements share one
  // loop length and stay in sync: build -> hold -> clear -> blank -> build again.
  anim(type, delay = 0, o = {}) {
    const b = Math.round(delay / STEP);
    const key = `${type}${o.k || ''}${b}`;
    if (!this.kf.has(key)) this.kf.set(key, this.#keyframes(key, type, b * STEP, o));
    return `an ${key}`;
  }
  #keyframes(key, type, d, o) {
    const T = this.T;
    const pc = (sec) => +Math.min(Math.max((sec / T) * 100, 0), CLEAR_FROM - 0.3).toFixed(3);
    const s = Math.max(pc(d), 0.01);
    const hide = 'opacity:0;';
    const clear = (hold) => `${CLEAR_FROM}%{${hold}}${CLEAR_TO}%,100%{${hide}${o.hideT || ''}}`;
    let frames = '';
    let origin = '';
    const lead = (css) => `0%,${s}%{${css}}`;
    switch (type) {
      case 'pop': {
        const p = o.dur || 0.4;
        frames =
          lead(`${hide}transform:scale(.2)`) +
          `${pc(d + p * 0.65)}%{opacity:1;transform:scale(1.18)}` +
          `${pc(d + p)}%{opacity:1;transform:scale(1)}` +
          clear('opacity:1;transform:scale(1)');
        break;
      }
      case 'rise': {
        const p = o.dur || 0.5;
        frames =
          lead(`${hide}transform:translateY(8px)`) +
          `${pc(d + p)}%{opacity:1;transform:translateY(0)}` +
          clear('opacity:1;transform:translateY(0)');
        break;
      }
      case 'fade': {
        const p = o.dur || 0.35;
        frames = lead(hide) + `${pc(d + p)}%{opacity:1}` + clear('opacity:1');
        break;
      }
      case 'drop': {
        const p = o.dur || 0.5;
        frames =
          lead(`${hide}transform:translateY(-70px)`) +
          `${pc(d + p * 0.7)}%{opacity:1;transform:translateY(3px)}` +
          `${pc(d + p)}%{opacity:1;transform:translateY(0)}` +
          clear('opacity:1;transform:translateY(0)');
        break;
      }
      case 'flip': {
        const p = o.dur || 0.5;
        frames =
          lead(`${hide}transform:scaleX(.02)`) +
          `${pc(d + p * 0.7)}%{opacity:1;transform:scaleX(1.06)}` +
          `${pc(d + p)}%{opacity:1;transform:scaleX(1)}` +
          clear('opacity:1;transform:scaleX(1)');
        break;
      }
      case 'grow': {
        // vertical line growing downwards
        const p = o.dur || 2;
        origin = 'transform-origin:50% 0%;';
        frames = lead(`${hide}transform:scaleY(0)`) + `${pc(d + 0.02)}%{opacity:1;transform:scaleY(0)}` + `${pc(d + p)}%{opacity:1;transform:scaleY(1)}` + clear('opacity:1;transform:scaleY(1)');
        break;
      }
      case 'bar': {
        // horizontal bar growing to the right
        const p = o.dur || 2;
        origin = 'transform-origin:0% 50%;';
        frames = lead(`${hide}transform:scaleX(0)`) + `${pc(d + 0.02)}%{opacity:1;transform:scaleX(0)}` + `${pc(d + p)}%{opacity:1;transform:scaleX(1)}` + clear('opacity:1;transform:scaleX(1)');
        break;
      }
      case 'glow': {
        // one soft pulse (used for the light sweep); invisible the rest of the loop
        const p = o.dur || 0.7;
        frames = `0%,${s}%{opacity:0}${pc(d + p * 0.4)}%{opacity:${o.max ?? 0.85}}${pc(d + p)}%{opacity:0}100%{opacity:0}`;
        break;
      }
      default:
        throw new Error('unknown animation ' + type);
    }
    return { css: `@keyframes ${key}{${frames}}.${key}{animation-name:${key};${origin}}` };
  }

  // ----- output -----
  async build(body) {
    const t = this.theme;
    const faces = [];
    for (const w of [400, 700]) {
      if (this.used[w].size) {
        const chars = [...this.used[w]].join('');
        faces.push(`@font-face{font-family:JB;font-weight:${w};src:url(data:font/woff2;base64,${await subsetBase64(w, chars)}) format("woff2")}`);
      }
    }
    const lv = t.levels.map((c, i) => `.c${i}{fill:${c}}`).join('');
    const sh = t.shades.map((c, i) => `.s${i + 1}{fill:${c}}`).join('');
    const lg = t.langs.map((c, i) => `.g${i}{fill:${c}}`).join('');
    const css =
      faces.join('') +
      `.f{font-family:JB,'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}` +
      `.bg{fill:${t.card}}.bd{stroke:${t.border};stroke-width:1.5}.ln{fill:${t.border}}` +
      `.tx{fill:${t.text}}.t2{fill:${t.text2}}.ac{fill:${t.accent}}.gold{fill:${t.gold}}.pn{fill:${t.panel}}.wh{fill:#fff}` +
      `.sk-ac{stroke:${t.accent}}.sk-tx{stroke:${t.text}}.sk-t2{stroke:${t.text2}}` +
      lv + sh + lg +
      `.an{animation-duration:${this.T}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:ease-out;transform-box:fill-box;transform-origin:center}` +
      `.blink{animation:blink 1.1s steps(1) infinite}@keyframes blink{50%{opacity:0}}` +
      [...this.kf.values()].map((k) => k.css).join('') +
      `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
    const { w, h } = this;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(this.title)}">` +
      `<title>${esc(this.title)}</title><style>${css}</style>${body}</svg>\n`
    );
  }
}
