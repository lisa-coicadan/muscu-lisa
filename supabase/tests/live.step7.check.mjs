// Étape 7 contre une VRAIE base Supabase de développement : instantanés (lecture par date, isolement) et lecture paginée.
// Comptes A et B créés à la main. JAMAIS contre la production.
const E = process.env;
const URL_ = E.SUPABASE_URL, KEY = E.SUPABASE_PUBLISHABLE_KEY;
for (const k of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'A_EMAIL', 'A_PASSWORD', 'B_EMAIL', 'B_PASSWORD']) if (!E[k]) { console.error('Variable manquante : ' + k); process.exit(2); }
if (/ieahlafvjkxshdpozyee/.test(URL_)) { console.error('Refusé : ceci ressemble à la production'); process.exit(2); }
let ok = 0, ko = 0;
const check = (n, c, x = '') => { c ? (ok++, console.log('ok  ', n)) : (ko++, console.log('FAIL', n, x)); };
const login = async (email, password) => { const j = await (await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json(); return { token: j.access_token, id: j.user.id }; };
const call = (who, method, path, body, extra = {}) => fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: KEY, Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...extra }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), range: r.headers.get('content-range') }));
const A = await login(E.A_EMAIL, E.A_PASSWORD), B = await login(E.B_EMAIL, E.B_PASSWORD);
const RUN = Date.now().toString(36);
// jsonb ne garde pas l'ordre des clés : on compare le contenu, pas la mise en forme.
const canon = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(canon) : Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]))) : v);

// Instantané : écrit comme l'app (created_at ISO), relu comme l'app (date renvoyée par la base, encodée)
const at = new Date(Date.now() + 60_000).toISOString();
const payload = { setupComplete: true, sessions: [{ id: `snap-${RUN}`, date: '2026-12-01' }], cardioSessions: [], marker: RUN };
const ins = await call(A, 'POST', 'backups', { user_id: A.id, created_at: at, data: payload }, { Prefer: 'return=minimal' });
check('A ajoute un instantané (date + contenu)', ins.status === 201, `${ins.status}`);
const list = await call(A, 'GET', 'backups?select=created_at&order=created_at.desc');
check('A voit la liste de ses instantanés, le plus récent d’abord', list.status === 200 && list.body.length >= 1 && Date.parse(list.body[0].created_at) === Date.parse(at), JSON.stringify(list.body).slice(0, 150));
const created = list.body[0].created_at;
const one = await call(A, 'GET', `backups?select=data&created_at=eq.${encodeURIComponent(created)}`);
check('A relit l’instantané par sa date (la forme renvoyée par la base fonctionne comme filtre)', one.status === 200 && one.body.length === 1 && one.body[0].data.marker === RUN, JSON.stringify(one.body).slice(0, 150));
check('Le contenu relu est identique à ce qui a été enregistré', JSON.stringify(canon(one.body[0]?.data)) === JSON.stringify(canon(payload)));
const latest = await call(A, 'GET', 'backups?select=created_at&order=created_at.desc&limit=1');
check('Le plus récent instantané se lit en une requête (sert au rythme hebdomadaire)', latest.status === 200 && latest.body.length === 1);
const other = await call(B, 'GET', `backups?select=data&created_at=eq.${encodeURIComponent(created)}`);
check('B ne peut pas lire l’instantané de A', other.status === 200 && other.body.length === 0);
const otherList = await call(B, 'GET', 'backups?select=created_at');
check('B ne voit aucun instantané de A dans sa liste', otherList.body.every((r) => r.created_at !== created));

// Lecture paginée : Range sur les séances de A
const rows = Array.from({ length: 7 }, (_, i) => ({ user_id: A.id, id: `pg-${RUN}-${i}`, session_date: `2026-01-0${i + 1}`, data: { i } }));
await call(A, 'POST', 'sessions', rows, { Prefer: 'return=minimal' });
const p1 = await call(A, 'GET', `sessions?select=id&id=like.pg-${RUN}-*&order=session_date.asc,id.asc`, undefined, { Range: '0-2', 'Range-Unit': 'items', Prefer: 'count=exact' });
const p2 = await call(A, 'GET', `sessions?select=id&id=like.pg-${RUN}-*&order=session_date.asc,id.asc`, undefined, { Range: '3-5', 'Range-Unit': 'items' });
const p3 = await call(A, 'GET', `sessions?select=id&id=like.pg-${RUN}-*&order=session_date.asc,id.asc`, undefined, { Range: '6-8', 'Range-Unit': 'items' });
const ids = [...p1.body, ...p2.body, ...p3.body].map((r) => r.id);
check('La lecture par pages renvoie les 7 séances, sans trou ni doublon, dans l’ordre', ids.length === 7 && new Set(ids).size === 7 && ids[0].endsWith('-0') && ids[6].endsWith('-6'), JSON.stringify(ids));
console.log(`\n${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
