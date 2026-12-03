// Mêmes contrôles que rls.check.mjs, mais contre une VRAIE base Supabase de développement,
// avec deux comptes de test A et B créés (et supprimés ensuite) à la main dans le tableau de bord.
// JAMAIS contre la production. Variables : SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY,
// A_EMAIL, A_PASSWORD, B_EMAIL, B_PASSWORD (aucun secret n'est écrit dans le dépôt).
const { SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: KEY, A_EMAIL, A_PASSWORD, B_EMAIL, B_PASSWORD } = process.env;
if (!URL_ || !KEY || !A_EMAIL || !A_PASSWORD || !B_EMAIL || !B_PASSWORD) { console.error('Variables manquantes'); process.exit(2); }
if (/ieahlafvjkxshdpozyee/.test(URL_)) { console.error('Refusé : ceci ressemble à la production'); process.exit(2); }

let ok = 0, ko = 0;
const pass = (n, extra = '') => { ok++; console.log('ok  ', n, extra); };
const fail = (n, extra = '') => { ko++; console.log('FAIL', n, extra); };

async function login(email, password) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const j = await r.json();
  if (!j.access_token) throw new Error('connexion impossible ' + email + ' : ' + JSON.stringify(j).slice(0, 120));
  return { token: j.access_token, id: j.user.id };
}
const call = (who, method, path, body, extra = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: KEY, Authorization: `Bearer ${who ? who.token : KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...extra }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const okRows = async (n, p, check) => { const r = await p; check(r) ? pass(n) : fail(n, `${r.status} ${JSON.stringify(r.body).slice(0, 150)}`); };
const denied = async (n, p) => { const r = await p; (r.status === 401 || r.status === 403 || (r.body && r.body.code === '42501')) ? pass(n, `(refusé ${r.status})`) : fail(n, `→ aurait dû être refusé : ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`); };

const refusedWith = async (n, p, status, code) => { const r = await p; (r.status === status && r.body && r.body.code === code) ? pass(n, `(refusé ${status} ${code})`) : fail(n, `→ attendu ${status} ${code} : ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`); };

const A = await login(A_EMAIL, A_PASSWORD), B = await login(B_EMAIL, B_PASSWORD);
const RUN = Date.now().toString(36); // identifiants uniques : le test peut être relancé sans nettoyage
const S1 = `s1-${RUN}`, C1 = `c1-${RUN}`;
const mk = (u, id) => ({ user_id: u.id, id, session_date: '2026-12-01', type_name: 'Push', data: { x: 1 } });

await okRows('A crée son profil', call(A, 'POST', 'profiles?on_conflict=user_id', { user_id: A.id, pseudo: 'A' }, { Prefer: 'resolution=merge-duplicates,return=representation' }), (r) => r.status === 200 || r.status === 201);
await okRows('A envoie une séance', call(A, 'POST', 'sessions', mk(A, S1)), (r) => r.status === 201);
await okRows('A envoie un cardio', call(A, 'POST', 'cardio_sessions', { user_id: A.id, id: C1, data: {} }), (r) => r.status === 201);
await okRows('A envoie ses réglages', call(A, 'POST', 'app_settings?on_conflict=user_id', { user_id: A.id, data: {} }, { Prefer: 'resolution=merge-duplicates,return=representation' }), (r) => r.status === 200 || r.status === 201);
await okRows('A renvoie la même séance : remplacée, pas dupliquée (upsert)', call(A, 'POST', 'sessions?on_conflict=user_id,id', { ...mk(A, S1), data: { x: 2 } }, { Prefer: 'resolution=merge-duplicates,return=representation' }), (r) => (r.status === 200 || r.status === 201) && r.body.length === 1 && r.body[0].data.x === 2);
await okRows('A a bien 1 seule séance', call(A, 'GET', `sessions?select=id&id=eq.${S1}`), (r) => r.body.length === 1);
await okRows('A marque sa séance supprimée (suppression douce)', call(A, 'PATCH', `sessions?id=eq.${S1}`, { deleted_at: new Date().toISOString() }), (r) => r.status === 200 && r.body.length === 1);
await okRows('A enregistre son consentement (date + version)', call(A, 'PATCH', `profiles?user_id=eq.${A.id}`, { consent_at: new Date().toISOString(), consent_version: '2026-12-v1' }), (r) => r.status === 200 && r.body.length === 1);
await refusedWith('Date de consentement sans version refusée (contrainte de la base)', call(A, 'PATCH', `profiles?user_id=eq.${A.id}`, { consent_version: null }), 400, '23514');
await denied('A ne peut pas effacer une séance (DELETE)', call(A, 'DELETE', `sessions?id=eq.${S1}`));
await denied('A ne peut pas effacer son profil (DELETE)', call(A, 'DELETE', `profiles?user_id=eq.${A.id}`));

await okRows('B ne voit aucune séance de A', call(B, 'GET', `sessions?select=id&user_id=eq.${A.id}`), (r) => r.body.length === 0);
await okRows('B ne voit pas le cardio de A', call(B, 'GET', `cardio_sessions?select=id&user_id=eq.${A.id}`), (r) => r.body.length === 0);
await okRows('B ne voit pas le profil de A', call(B, 'GET', `profiles?select=user_id&user_id=eq.${A.id}`), (r) => r.body.length === 0);
await okRows('B ne voit pas les réglages de A', call(B, 'GET', `app_settings?select=user_id&user_id=eq.${A.id}`), (r) => r.body.length === 0);
await okRows('B ne modifie aucune séance de A (0 ligne)', call(B, 'PATCH', `sessions?id=eq.${S1}`, { data: { hack: 1 } }), (r) => r.body.length === 0);
await denied('B ne peut pas écrire une séance au nom de A', call(B, 'POST', 'sessions', mk(A, 'faux')));
await denied('B ne peut pas créer un profil au nom de A', call(B, 'POST', 'profiles', { user_id: A.id, pseudo: 'pirate' }));
await okRows('B écrit sa séance avec le même id que A (clé = compte + id)', call(B, 'POST', 'sessions', mk(B, S1)), (r) => r.status === 201);
await denied('B ne peut pas donner sa séance à A (changer user_id)', call(B, 'PATCH', `sessions?id=eq.${S1}`, { user_id: A.id }));
await okRows('A voit toujours sa propre séance intacte (data.x = 2)', call(A, 'GET', `sessions?select=data&id=eq.${S1}`), (r) => r.body.length === 1 && r.body[0].data.x === 2);

await denied('Un compte connecté ne peut pas lire admins', call(A, 'GET', 'admins?select=*'));
await denied('Un compte connecté ne peut pas s\'ajouter à admins', call(B, 'POST', 'admins', { user_id: B.id }));
for (const t of ['profiles', 'sessions', 'cardio_sessions', 'app_settings', 'backups', 'admins'])
  await denied(`Visiteur anonyme (clé publique seule) ne lit pas ${t}`, call(null, 'GET', `${t}?select=*`));
await denied('Visiteur anonyme ne peut pas écrire une séance', call(null, 'POST', 'sessions', mk(A, 'anon1')));

// On part de la date du dernier instantané existant (des passages précédents peuvent en avoir laissé).
const last = await call(A, 'GET', 'backups?select=created_at&order=created_at.desc&limit=1');
const base = Math.max(Date.now(), last.body && last.body[0] ? Date.parse(last.body[0].created_at) : 0);
for (let i = 1; i <= 7; i++) await call(A, 'POST', 'backups', { user_id: A.id, created_at: new Date(base + i * 1000).toISOString(), data: { n: i } });
await okRows('Seuls les 5 derniers instantanés sont gardés (reste 3 à 7)', call(A, 'GET', 'backups?select=data&order=created_at.asc'), (r) => r.body.length === 5 && r.body[0].data.n === 3);
await denied('A ne peut pas modifier un instantané', call(A, 'PATCH', 'backups?user_id=eq.' + A.id, { data: {} }));
await denied('A ne peut pas supprimer un instantané', call(A, 'DELETE', 'backups?user_id=eq.' + A.id));
await okRows('B ne voit aucun instantané de A', call(B, 'GET', `backups?select=user_id&user_id=eq.${A.id}`), (r) => r.body.length === 0);
await refusedWith('prune_backups est introuvable pour l\'app (non appelable à la main)', call(A, 'POST', 'rpc/prune_backups', {}), 404, 'PGRST202');

console.log(`\n${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
