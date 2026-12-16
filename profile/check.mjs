// Checks every generated SVG: valid XML, draws without errors, and follows GitHub's image rules.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT } from './lib/core.mjs';

const dir = path.join(ROOT, 'profile/cards');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.svg')).sort();
const problems = [];
const bad = (f, msg) => problems.push(`${f}: ${msg}`);

// tiny well-formedness check: tags must nest and close properly
function wellFormed(xml) {
  const stack = [];
  const re = /<(\/?)([A-Za-z][\w:-]*)([^>]*?)(\/?)>/g;
  let m;
  const body = xml.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, '');
  while ((m = re.exec(body))) {
    const [, close, name, , self] = m;
    if (self) continue;
    if (!close) stack.push(name);
    else if (stack.pop() !== name) return `unexpected </${name}>`;
  }
  return stack.length ? `unclosed <${stack.at(-1)}>` : null;
}

let total = 0;
for (const f of files) {
  const xml = fs.readFileSync(path.join(dir, f), 'utf8');
  total += xml.length;
  const wf = wellFormed(xml);
  if (wf) bad(f, 'not well-formed: ' + wf);
  if (/<script|<foreignObject|<image\b|@import|javascript:|\son\w+=/i.test(xml)) bad(f, 'contains script, foreignObject, image or an event handler');
  if (/(href|src)="https?:/i.test(xml) || /url\(\s*['"]?https?:/i.test(xml)) bad(f, 'loads something from outside the file');
  if (/:hover|:active|:focus/.test(xml)) bad(f, 'uses hover/active/focus');
  if (!/@media \(prefers-reduced-motion:reduce\)\{\*\{animation:none!important\}\}/.test(xml)) bad(f, 'missing prefers-reduced-motion rule');
  if (!/@font-face\{font-family:JB/.test(xml)) bad(f, 'JetBrains Mono is not embedded');
  if (!/<title>.+<\/title>/.test(xml) || !/aria-label=/.test(xml)) bad(f, 'missing title / aria-label');
  const T = [...xml.matchAll(/animation-duration:([\d.]+)s/g)].map((m) => +m[1]);
  if (T.length && (T[0] < 10 || T[0] > 14)) bad(f, `loop length ${T[0]}s is outside 10-14s`);
  try {
    const meta = await sharp(Buffer.from(xml)).metadata();
    const vb = xml.match(/viewBox="0 0 (\d+) (\d+)"/);
    if (!vb || +vb[1] !== meta.width || +vb[2] !== meta.height) bad(f, 'size does not match viewBox');
    await sharp(Buffer.from(xml)).resize(64).raw().toBuffer(); // forces a real draw
  } catch (e) {
    bad(f, 'does not render: ' + e.message);
  }
}

// every <img> in README needs alt text, and every referenced card must exist
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
for (const tag of readme.match(/<img [^>]*>/g) || []) {
  if (!/alt="[^"]+"/.test(tag)) bad('README.md', 'image without alt text: ' + tag.slice(0, 80));
}
for (const m of readme.matchAll(/(?:src|srcset)="(profile\/cards\/[^"]+)"/g)) {
  if (!fs.existsSync(path.join(ROOT, m[1]))) bad('README.md', 'missing file ' + m[1]);
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) found.`);
  process.exit(1);
}
console.log(`OK: ${files.length} SVGs valid, ${(total / 1024).toFixed(0)} KB total, README images all have alt text.`);
