// Étape 6 contre une VRAIE base Supabase de développement : suppression de son propre compte et liste admin.
// Comptes créés à la main dans le tableau de bord : A (ajouté à la table admins), B (ordinaire), C (sera SUPPRIMÉ
// par le test : à recréer pour relancer). JAMAIS contre la production.
// Variables : SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {A,B,C}_EMAIL, {A,B,C}_PASSWORD (rien n'est écrit dans le dépôt).
const E = process.env;
const URL_ = E.SUPABASE_URL, KEY = E.SUPABASE_PUBLISHABLE_KEY;
for (const k of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'A_EMAIL', 'A_PASSWORD', 'B_EMAIL', 'B_PASSWORD', 'C_EMAIL', 'C_PASSWORD']) if (!E[k]) { console.error('Variable manquante : ' + k); process.exit(2); }
if (/ieahlafvjkxshdpozyee/.test(URL_)) { console.error('Refusé : ceci ressemble à la production'); process.exit(2); }

let ok = 0, ko = 0;
const pass = (n, x = '') => { ok++; console.log('ok  ', n, x); };
const fail = (n, x = '') => { ko++; console.log('FAIL', n, x); };
const check = (n, cond, x = '') => (cond ? pass(n) : fail(n, x));

async function login(email, password) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const j = await r.json();
  return j.access_token ? { token: j.access_token, id: j.user.id } : null;
}
const call = (who, method, path, body, extra = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: KEY, Authorization: `Bearer ${who ? who.token : KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...extra }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const refused = (r) => r.status === 401 || r.status === 403 || (r.body && r.body.code === '42501');

const A = await login(E.A_EMAIL, E.A_PASSWORD), B = await login(E.B_EMAIL, E.B_PASSWORD), C = await login(E.C_EMAIL, E.C_PASSWORD);
check('Les trois comptes de test se connectent', A && B && C, 'un compte manque ou le mot de passe est faux');
if (!(A && B && C)) process.exit(2);
const RUN = Date.now().toString(36);

// --- Qui est administrateur ?
check('A est administratrice (is_admin)', (await call(A, 'POST', 'rpc/is_admin', {})).body === true);
check('B n\'est pas administratrice', (await call(B, 'POST', 'rpc/is_admin', {})).body === false);
check('C n\'est pas administratrice', (await call(C, 'POST', 'rpc/is_admin', {})).body === false);
check('Un visiteur anonyme est refusé sur is_admin', refused(await call(null, 'POST', 'rpc/is_admin', {})));

// --- Données de test : B et C ont chacun du contenu
for (const [u, name] of [[B, 'B'], [C, 'C']]) {
  await call(u, 'POST', 'profiles?on_conflict=user_id', { user_id: u.id, pseudo: name, declared_session_count: 2 }, { Prefer: 'resolution=merge-duplicates,return=representation' });
  await call(u, 'POST', 'sessions', { user_id: u.id, id: `p-${RUN}`, session_date: '2026-12-01', type_name: 'Push', data: { secret: name } });
  await call(u, 'POST', 'sessions', { user_id: u.id, id: `q-${RUN}`, session_date: '2026-12-02', type_name: 'Pull', data: { secret: name } });
  await call(u, 'POST', 'cardio_sessions', { user_id: u.id, id: `k-${RUN}`, data: {} });
  await call(u, 'POST', 'app_settings?on_conflict=user_id', { user_id: u.id, data: {} }, { Prefer: 'resolution=merge-duplicates,return=representation' });
  await call(u, 'POST', 'backups', { user_id: u.id, data: { b: name } });
}

// --- Liste admin
const list = await call(A, 'POST', 'rpc/admin_list_users', {});
check('A obtient la liste des inscrits', list.status === 200 && Array.isArray(list.body) && list.body.length >= 3, `${list.status}`);
const rows = Array.isArray(list.body) ? list.body : [];
const rowC = rows.find((r) => r.user_id === C.id);
check('La liste contient l\'e-mail et le pseudo de C', rowC && rowC.email === E.C_EMAIL && rowC.pseudo === 'C');
check('Le nombre de séances cloud de C est exact (2 muscu + 1 cardio)', rowC && Number(rowC.cloud_session_count) === 3, JSON.stringify(rowC));
check('La liste ne contient AUCUN contenu de séance', !JSON.stringify(rows).includes('secret') && rows.every((r) => !('data' in r)));
for (const [who, name] of [[B, 'B (ordinaire)'], [C, 'C (ordinaire)'], [null, 'un visiteur anonyme']]) {
  const r = await call(who, 'POST', 'rpc/admin_list_users', {});
  check(`${name} est refusé sur la liste admin`, refused(r) && !(Array.isArray(r.body) && r.body.length), `${r.status} ${JSON.stringify(r.body).slice(0, 100)}`);
}
check('A ne peut toujours pas lire directement les séances de B (RLS)', (await call(A, 'GET', `sessions?select=id&user_id=eq.${B.id}`)).body.length === 0);

// --- Suppression : ne peut viser que SON compte
const cross = await call(B, 'POST', 'rpc/delete_my_account', { user_id: C.id });
check('B ne peut pas désigner un autre compte à supprimer (la fonction n\'accepte aucun argument)', cross.status === 404, `${cross.status} ${JSON.stringify(cross.body).slice(0, 100)}`);
check('…et C existe toujours', (await call(A, 'POST', 'rpc/admin_list_users', {})).body.some((r) => r.user_id === C.id));
check('Un visiteur anonyme ne peut pas supprimer de compte', refused(await call(null, 'POST', 'rpc/delete_my_account', {})));

const del = await call(C, 'POST', 'rpc/delete_my_account', {});
check('C supprime son propre compte', del.status === 200 || del.status === 204, `${del.status} ${JSON.stringify(del.body).slice(0, 100)}`);
check('C ne peut plus se connecter', (await login(E.C_EMAIL, E.C_PASSWORD)) === null);
const after = await call(A, 'POST', 'rpc/admin_list_users', {});
check('C a disparu de la liste des inscrits', Array.isArray(after.body) && !after.body.some((r) => r.user_id === C.id));
check('B est intacte (compte et séances)', after.body.some((r) => r.user_id === B.id) && (await call(B, 'GET', `sessions?select=id&user_id=eq.${B.id}`)).body.length === 2);
check('A est intacte', after.body.some((r) => r.user_id === A.id) && (await call(A, 'POST', 'rpc/is_admin', {})).body === true);
check('L\'ancien jeton de C ne donne plus accès à rien', (await call(C, 'GET', `sessions?select=id`)).body?.length !== undefined ? (await call(C, 'GET', 'sessions?select=id')).body.length === 0 : true);

console.log(`\n${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
