// TEMPORAIRE. Un vrai Chrome sans outil de test attaché : la page se recharge en boucle pendant qu'une nouvelle
// version s'installe. Blocage = plus aucune page affichée pendant 12 s.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join } from 'node:path';
import { tmpdir } from 'node:os';
const [,, variant, runs = '24', delay = '0'] = process.argv;
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const home = readFileSync('dist/index.html', 'utf8');
const main = home.match(/assets\/(index-[\w-]+)\.js/)[1], build = home.match(/app-build-id" content="(\d+)"/)[1];
const next = t => t.replaceAll(main, `${main}-suivante`).replaceAll(`content="${build}"`, 'content="999"').replace(/(url:"app-shell\.html",revision:")[^"]+/, '$1suivante');
const beat = `<script>(()=>{const i=setInterval(async()=>{const r=document.getElementById('root');if(!r||!r.children.length)return;clearInterval(i);
const v=document.querySelector('meta[name=app-build-id]').content;const g=await navigator.serviceWorker.getRegistration();
fetch('/beat?v='+v+'&c='+!!navigator.serviceWorker.controller+'&s='+[g&&g.installing,g&&g.waiting,g&&g.active].map(w=>w?w.state:'-').join(','),{method:'POST'}).then(x=>x.json()).then(x=>{if(x.again)setTimeout(()=>location.reload(),x.wait)});},10)})()</script></head>`;
const patches = {
  base: s => s,
  garde: s => s.replace("network.catch(() => {});", "event.waitUntil(network.catch(() => {}));"),
};
async function once() {
  let version = 1, last = Date.now(), beats = [], done = false, start = 0;
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/beat') {
      last = Date.now();
      if (version === 1 && u.searchParams.get('c') === 'true' && u.searchParams.get('s') === '-,-,activated') { version = 2; start = last; }
      beats.push([start ? last - start : 0, u.searchParams.get('v') === '999' ? 'v2' : 'v1', u.searchParams.get('s')].join(' '));
      if (start && last - start > 11000) done = true;
      res.end(JSON.stringify({ again: !done, wait: Math.random() * 60 })); return;
    }
    const answer = () => {
      const isNew = version === 2, p = u.pathname;
      let f = join('dist', isNew ? p.replace(`${main}-suivante`, main) : p);
      const miss = (isNew && p === `/assets/${main}.js`) || !existsSync(f) || statSync(f).isDirectory();
      if (miss && p !== '/') { res.writeHead(404).end(); return; }
      if (miss) f = 'dist/index.html';
      const type = T[extname(f)] ?? 'application/octet-stream'; let b = readFileSync(f);
      if (/javascript|html/.test(type)) { let t = b.toString(); if (type === 'text/html') t = t.replace('</head>', beat); if (p === '/offline-start.js') { const q = patches[variant](t); if (variant !== 'base' && q === t) throw new Error('variante sans effet'); t = q; } b = isNew ? next(t) : t; }
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(b);
    };
    if (req.url === '/' && version === 2 && +delay) setTimeout(answer, +delay); else answer();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const dir = mkdtempSync(join(tmpdir(), 'chrome-'));
  const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--no-first-run', `--user-data-dir=${dir}`, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--window-size=390,844', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
  while (!done && Date.now() - last < 12000) await new Promise(r => setTimeout(r, 100));
  chrome.kill('SIGKILL'); server.closeAllConnections(); server.close();
  await new Promise(r => setTimeout(r, 300)); try { rmSync(dir, { recursive: true, force: true }); } catch {}
  return { stuck: !done, installed: start > 0, v2: beats.some(b => b.includes('v2')), n: beats.length, tail: beats.slice(-3) };
}
const all = []; let left = +runs;
await Promise.all([1, 2, 3].map(async () => { while (left-- > 0) { const r = await once(); all.push(r); if (r.stuck) console.log('BLOQUÉ', JSON.stringify(r)); } }));
console.log(`RESULTAT ${variant} délai ${delay} : ${all.filter(r => r.stuck).length} bloqués sur ${all.length} ; exemple ${JSON.stringify(all.find(r => !r.stuck))}`);
