// TEMPORAIRE. Un vrai Chrome sans outil de test attaché : la page se recharge en boucle pendant qu'une nouvelle
// version s'installe. Blocage = plus aucune page affichée pendant 12 s.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
const [,, mode, minutes = '4', variant = 'base'] = process.argv;
const one = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('variante sans effet : ' + a); return s.replace(a, b); };
const patch = { final: {}, base: { '/offline-start.js': () => execSync('git show origin/dev:public/offline-start.js').toString() },
  garde: { '/offline-start.js': s => one(s, 'network.catch(() => {});', 'event.waitUntil(network.catch(() => {}));') },
  abandon: { '/offline-start.js': s => one(one(one(s, 'const network = fromNetwork(event.request);', 'const stop = new AbortController(); const network = fromNetwork(event.request, stop.signal);'), 'async function fromNetwork(request) {\n  const response = await fetch(request);', 'async function fromNetwork(request, signal) {\n  const response = await fetch(request, { signal });'), 'return (await savedShell().catch(() => undefined)) || network;', 'const s = await savedShell().catch(() => undefined); if (s) stop.abort(); return s || network;') },
  page: { '/sw.js': s => one(s, 'self.skipWaiting()', 'self.addEventListener("message",e=>{e.data==="go"&&self.skipWaiting()})') },
}[variant];
const END = Date.now() + minutes * 60000;
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const home = readFileSync('dist/index.html', 'utf8');
const main = home.match(/assets\/(index-[\w-]+)\.js/)[1], build = home.match(/app-build-id" content="(\d+)"/)[1];
const next = (t, n) => n === 1 ? t : t.replaceAll(main, `${main}-v${n}`).replaceAll(`content="${build}"`, `content="${n}"`).replace(/(url:"app-shell\.html",revision:")[^"]+/, `$1v${n}`);
// Prête : affichée. Puis la nouvelle version commence à s'installer, et la page se recharge pour s'ouvrir pile à la relève.
const beat = `<script>(()=>{const i=setInterval(async()=>{const r=document.getElementById('root');if(!r||!r.children.length)return;clearInterval(i);
const g=await navigator.serviceWorker.getRegistration();const c=!!navigator.serviceWorker.controller&&g&&!g.installing&&!g.waiting&&g.active&&g.active.state==='activated';
PAGE
const x=await(await fetch('/beat?c='+!!c+'&v='+document.querySelector('meta[name=app-build-id]').content,{method:'POST'})).json();
if(x.reload!==undefined){if(x.update)await g.update();setTimeout(()=>location.reload(),x.reload)}},10)})()</script></head>`;
const goPage = `if(g){const go=w=>w&&w.postMessage('go');go(g.waiting);g.addEventListener('updatefound',()=>{const w=g.installing;w&&w.addEventListener('statechange',()=>w.state==='installed'&&go(w))})}`;
const WAIT = 5000, LATE = 3000;
let cycles = 0, stuck = 0, slow = 0; const where = [];
async function session() {
  let version = 1, last = Date.now(), phase = 'repos', jitter = 0, seen = 0, reloadAt = 0;
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/beat') {
      const now = Date.now(); last = now; seen++;
      let r = {};
      if (phase === 'vise') { cycles++; if (now - reloadAt > 5500) slow++; phase = 'repos'; r = { reload: 4500 }; }
      else if (u.searchParams.get('c') === 'true') { version++; phase = 'vise'; jitter = Math.round(Math.random() * 1400 - 700); r = { update: true, reload: WAIT - LATE + jitter }; reloadAt = now + r.reload; }
      else r = { reload: 4500 };
      res.end(JSON.stringify(r)); return;
    }
    const n = version, p = u.pathname;
    const answer = () => {
      let f = join('dist', p.replace(`${main}-v${n}`, main));
      const miss = (n > 1 && p === `/assets/${main}.js`) || (/-v\d+\.js/.test(p) && !p.includes(`-v${n}.js`)) || !existsSync(f) || statSync(f).isDirectory();
      if (miss && p !== '/') { res.writeHead(404).end(); return; }
      if (miss) f = 'dist/index.html';
      const type = T[extname(f)] ?? 'application/octet-stream'; let b = readFileSync(f);
      if (/javascript|html/.test(type)) { let t = b.toString(); if (patch[p]) t = patch[p](t); if (type === 'text/html') t = t.replace('</head>', () => beat.replace('PAGE', () => variant === 'page' ? goPage : '')); b = next(t, n); }
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(b);
    };
    if (req.url === '/' && phase === 'vise') setTimeout(answer, 3300); else answer();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`, exe = '/usr/bin/google-chrome', rules = '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1';
  let stop;
  if (mode === 'outil') { const b = await chromium.launch({ executablePath: exe, args: [rules] }); const page = await (await b.newContext()).newPage(); await page.goto(url).catch(() => {}); stop = () => b.close(); }
  else { const dir = mkdtempSync(join(tmpdir(), 'chrome-')); const c = spawn(exe, ['--headless=new', '--no-sandbox', '--no-first-run', `--user-data-dir=${dir}`, rules, url], { stdio: 'ignore' }); stop = async () => { c.kill('SIGKILL'); await new Promise(r => setTimeout(r, 300)); try { rmSync(dir, { recursive: true, force: true }); } catch {} }; }
  while (Date.now() < END && Date.now() - last < 15000) await new Promise(r => setTimeout(r, 100));
  if (Date.now() < END && seen > 3) { stuck++; where.push(`${phase}:${jitter}`); }
  await stop(); server.closeAllConnections(); server.close();
}
await Promise.all([1, 2].map(async () => { while (Date.now() < END) await session(); }));
console.log(`RESULTAT ${mode} ${variant} : ${stuck} bloqués, ${cycles} relèves réussies dont ${slow} lentes ; ${where.join(' ')}`);
process.exit(0);
