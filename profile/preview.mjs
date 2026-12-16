// Builds profile/preview/index.html from README.md and serves the project folder locally.
// Shows the README at GitHub's content width in light, dark, side by side, or following your system theme.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './lib/core.mjs';

const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const forced = (mode) =>
  readme
    .replace(/<picture>[\s\S]*?<img src="profile\/cards\/([^"]+)-light\.svg"([^>]*)>\s*<\/picture>/g, `<img src="../cards/$1-${mode}.svg"$2>`);
const auto = readme.replace(/profile\/cards\//g, '../cards/');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Profile README preview</title>
<style>
  :root{color-scheme:light dark}
  body{margin:0;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;background:#eef1f4;color:#1f2328}
  header{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;padding:10px 16px;background:#fff;border-bottom:1px solid #d0d7de}
  header b{margin-right:auto}
  button{font:inherit;padding:5px 12px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa;cursor:pointer}
  button[aria-pressed=true]{background:#0b8f5e;border-color:#0b8f5e;color:#fff}
  main{display:flex;gap:24px;justify-content:center;padding:24px;overflow-x:auto;align-items:flex-start}
  .pane{flex:none;width:888px;box-sizing:border-box;border:1px solid #d0d7de;border-radius:6px;padding:32px 32px 16px}
  .pane h6{margin:-12px 0 14px;font:600 12px/1 ui-monospace,Menlo,monospace;opacity:.6;letter-spacing:.04em;text-transform:uppercase}
  .light{background:#fff;color:#1f2328}
  .dark{background:#0d1117;color:#e6edf3;border-color:#30363d}
  .pane p{margin:0 0 16px}
  .pane img{max-width:100%;height:auto;vertical-align:top}
  .pane a{display:contents}
  .hide{display:none}
</style></head>
<body>
<header><b>Profile README preview &nbsp;<span style="font-weight:400;opacity:.6">888 px, GitHub's README width</span></b>
  <button data-v="light" aria-pressed="false">Light</button>
  <button data-v="dark" aria-pressed="false">Dark</button>
  <button data-v="both" aria-pressed="true">Side by side</button>
  <button data-v="auto" aria-pressed="false">Follow system</button>
</header>
<main>
  <section class="pane light" data-p="light"><h6>Light mode</h6>${forced('light')}</section>
  <section class="pane dark" data-p="dark"><h6>Dark mode</h6>${forced('dark')}</section>
  <section class="pane hide" data-p="auto"><h6>Follows your system theme (uses the real &lt;picture&gt; markup)</h6>${auto}</section>
</main>
<script>
  const show = (v) => {
    const want = v === 'both' ? ['light', 'dark'] : [v];
    document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('hide', !want.includes(p.dataset.p)));
    document.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  };
  document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => show(b.dataset.v)));
</script>
</body></html>`;

const dir = path.join(ROOT, 'profile/preview');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'index.html'), html);

if (process.argv.includes('--build-only')) {
  console.log('Wrote profile/preview/index.html');
} else {
  const port = Number(process.env.PORT) || 4173;
  const types = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.css': 'text/css' };
  http
    .createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/') p = '/preview/index.html';
      const file = path.join(ROOT, 'profile', p);
      if (!file.startsWith(path.join(ROOT, 'profile')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    })
    .listen(port, () => console.log(`Preview running at http://localhost:${port}/`));
}
