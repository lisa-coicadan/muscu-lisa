// Étape 8 contre une VRAIE base de développement : l'envoi automatique met à jour la date de dernière
// sauvegarde du profil, et seulement celle de la personne connectée. JAMAIS contre la production.
const E = process.env;
const URL_ = E.SUPABASE_URL, KEY = E.SUPABASE_PUBLISHABLE_KEY;
for (const k of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'A_EMAIL', 'A_PASSWORD', 'B_EMAIL', 'B_PASSWORD']) if (!E[k]) { console.error('Variable manquante : ' + k); process.exit(2); }
if (/ieahlafvjkxshdpozyee/.test(URL_)) { console.error('Refusé : ceci ressemble à la production'); process.exit(2); }
let ok = 0, ko = 0;
const check = (n, c, x = '') => { c ? (ok++, console.log('ok  ', n)) : (ko++, console.log('FAIL', n, x)); };
const login = async (email, password) => { const j = await (await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json(); return { token: j.access_token, id: j.user.id }; };
const call = (who, method, path, body, extra = {}) => fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: KEY, Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...extra }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const A = await login(E.A_EMAIL, E.A_PASSWORD), B = await login(E.B_EMAIL, E.B_PASSWORD);
const RUN = Date.now().toString(36);

const profA = await call(A, 'GET', `profiles?select=last_sync_at,pseudo&user_id=eq.${A.id}`);
check('A a un profil', profA.status === 200 && profA.body.length === 1, JSON.stringify(profA.body));
const t = new Date().toISOString();
const up = await call(A, 'PATCH', `profiles?user_id=eq.${A.id}`, { last_sync_at: t });
check('A met à jour sa date de dernière sauvegarde (comme l’envoi automatique)', up.status === 200 && up.body.length === 1 && Date.parse(up.body[0].last_sync_at) === Date.parse(t), JSON.stringify(up.body));
const bad = await call(B, 'PATCH', `profiles?user_id=eq.${A.id}`, { last_sync_at: '2000-01-01T00:00:00Z' });
check('B ne peut pas modifier le profil de A', bad.status === 200 && bad.body.length === 0, JSON.stringify(bad.body));
const re = await call(A, 'GET', `profiles?select=last_sync_at&user_id=eq.${A.id}`);
check('La date de A est intacte après la tentative de B', Date.parse(re.body[0].last_sync_at) === Date.parse(t));

// Envoi répété de la même séance (upsert) : une seule ligne, contenu à jour (séance modifiée)
const id = `auto-${RUN}`;
const row = (note) => ({ user_id: A.id, id, session_date: '2026-12-01', data: { note }, fingerprint: note });
const post = (r) => call(A, 'POST', 'sessions?on_conflict=user_id,id', r, { Prefer: 'resolution=merge-duplicates,return=minimal' });
const p1 = await post(row('v1')); const p2 = await post(row('v1')); const p3 = await post(row('v2'));
check('Trois envois (identique, identique, modifié) acceptés', [p1, p2, p3].every((p) => p.status === 201 || p.status === 200 || p.status === 204), `${p1.status} ${p2.status} ${p3.status}`);
const rows = await call(A, 'GET', `sessions?select=id,data&id=eq.${id}`);
check('Une seule ligne, avec la dernière version', rows.body.length === 1 && rows.body[0].data.note === 'v2', JSON.stringify(rows.body));
console.log(`\n${ok} ok, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
