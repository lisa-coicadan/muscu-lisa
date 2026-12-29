// Vérifie les règles d'accès de supabase/migrations/*.sql sur un vrai Postgres en mémoire (PGlite).
// On imite le minimum de Supabase : schéma auth, auth.users, auth.uid(), rôles anon / authenticated.
// Sortie : une ligne par vérification, code de sortie 1 au premier échec.
import { PGlite } from '@electric-sql/pglite';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const migDir = path.join(dir, '..', 'migrations');
const db = new PGlite({ extensions: { fuzzystrmatch } });

await db.exec(`
  create role anon nologin;
  create role authenticated nologin; create role service_role nologin;
  create schema auth; create schema extensions; grant usage on schema extensions to anon, authenticated;
  create table auth.users (id uuid primary key, email varchar, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  -- Imitation minimale de Supabase Realtime (canaux privés).
  create schema realtime; grant usage on schema realtime to authenticated;
  create table realtime.messages (id uuid default gen_random_uuid(), topic text, extension text, payload jsonb, event text, private boolean);
  alter table realtime.messages enable row level security; grant select, insert on realtime.messages to authenticated;
  create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
    $$ insert into realtime.messages (payload, event, topic, private, extension) values (payload, event, topic, private, 'broadcast') $$;
`);
for (const f of readdirSync(migDir).filter((n) => n.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(path.join(migDir, f), 'utf8'));
}

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@test.invalid'), ('${B}', 'b@test.invalid')`);

let ok = 0, ko = 0;
const as = async (role, uid) => {
  await db.exec(`reset role`);
  if (uid) await db.exec(`select set_config('request.jwt.claim.sub','${uid}', false)`);
  else await db.exec(`select set_config('request.jwt.claim.sub','', false)`);
  if (role) await db.exec(`set role ${role}`);
};
const expectOk = async (name, fn, check = () => true) => {
  try { const r = await fn(); if (check(r)) { ok++; console.log('ok  ', name); } else { ko++; console.log('FAIL', name, JSON.stringify(r?.rows ?? r)); } }
  catch (e) { ko++; console.log('FAIL', name, '→ erreur inattendue :', e.message); }
};
const expectDenied = async (name, fn) => {
  try { await fn(); ko++; console.log('FAIL', name, '→ aurait dû être refusé'); }
  catch (e) { ok++; console.log('ok  ', name, '(refusé :', e.message.split('\n')[0] + ')'); }
};
const q = (sql) => () => db.query(sql);
const count = (r) => Number(r.rows[0].n);

const sess = (u, id) => `insert into sessions (user_id,id,session_date,type_name,data) values ('${u}','${id}','2026-12-01','Push','{"x":1}')`;

// --- A écrit ses propres données
await as('authenticated', A);
await expectOk('A peut créer son profil', q(`insert into profiles (user_id,pseudo) values ('${A}','lisa')`));
await expectOk('A peut envoyer une séance', q(sess(A, 's1')));
await expectOk('A peut envoyer une séance cardio', q(`insert into cardio_sessions (user_id,id,data) values ('${A}','c1','{}')`));
await expectOk('A peut envoyer ses réglages', q(`insert into app_settings (user_id,data) values ('${A}','{}')`));
await expectOk('A peut relire sa séance', q(`select count(*) n from sessions`), (r) => count(r) === 1);
await expectOk('A peut mettre à jour sa séance (renvoi)', q(`update sessions set data='{"x":2}' where id='s1' returning 1`), (r) => r.rows.length === 1);
await expectOk('A peut marquer sa séance supprimée (suppression douce)', q(`update sessions set deleted_at=now() where id='s1' returning 1`), (r) => r.rows.length === 1);

// --- Consentement : date ET version du texte, ensemble ou pas du tout
await expectOk('A enregistre son consentement (date + version du texte)', q(`update profiles set consent_at=now(), consent_version='2026-12-v1' where user_id='${A}' returning 1`), (r) => r.rows.length === 1);
await expectDenied('Une date de consentement sans version est refusée', q(`update profiles set consent_version=null where user_id='${A}'`));
await expectDenied('Une version sans date de consentement est refusée', q(`update profiles set consent_at=null where user_id='${A}'`));
await expectOk('La version du consentement est bien relue', q(`select consent_version v from profiles`), (r) => r.rows[0].v === '2026-12-v1');

// --- A ne peut PAS supprimer pour de vrai
await expectDenied('A ne peut pas effacer une séance (DELETE)', q(`delete from sessions where id='s1'`));
await expectDenied('A ne peut pas effacer un cardio (DELETE)', q(`delete from cardio_sessions where id='c1'`));
await expectDenied('A ne peut pas effacer ses réglages (DELETE)', q(`delete from app_settings`));
await expectDenied('A ne peut pas effacer son profil (DELETE)', q(`delete from profiles`));

// --- B ne voit rien de A, ne peut rien modifier chez A
await as('authenticated', B);
await expectOk('B ne voit aucune séance de A', q(`select count(*) n from sessions`), (r) => count(r) === 0);
await expectOk('B ne voit aucun cardio de A', q(`select count(*) n from cardio_sessions`), (r) => count(r) === 0);
await expectOk('B ne voit pas le profil de A', q(`select count(*) n from profiles`), (r) => count(r) === 0);
await expectOk('B ne voit pas les réglages de A', q(`select count(*) n from app_settings`), (r) => count(r) === 0);
await expectOk('B ne peut modifier aucune séance de A (0 ligne touchée)', q(`update sessions set data='{"hack":1}' where id='s1' returning 1`), (r) => r.rows.length === 0);
await expectDenied('B ne peut pas écrire une séance au nom de A', q(sess(A, 'faux')));
await expectDenied('B ne peut pas créer un profil au nom de A', q(`insert into profiles (user_id,pseudo) values ('${A}','pirate')`));
await expectOk('B peut écrire sa propre séance avec le même id que A (clé = compte + id)', q(sess(B, 's1')));
await expectOk('B voit uniquement la sienne', q(`select count(*) n from sessions`), (r) => count(r) === 1);
await expectDenied('B ne peut pas « donner » sa séance à A (changer user_id)', q(`update sessions set user_id='${A}' where id='s1'`));

// --- Personne ne peut lire ni écrire la table admins
await expectDenied('Un compte connecté ne peut pas lire admins', q(`select * from admins`));
await expectDenied('Un compte connecté ne peut pas s\'ajouter dans admins', q(`insert into admins (user_id) values ('${B}')`));

// --- Visiteur anonyme (clé publique sans connexion)
await as('anon');
for (const t of ['profiles', 'sessions', 'cardio_sessions', 'app_settings', 'backups', 'admins'])
  await expectDenied(`Visiteur anonyme ne peut pas lire ${t}`, q(`select * from ${t}`));
await expectDenied('Visiteur anonyme ne peut pas écrire de séance', q(sess(A, 'anon1')));

// --- Instantanés : ajout seulement, 5 conservés
await as('authenticated', A);
for (let i = 1; i <= 7; i++)
  await expectOk(`A ajoute l'instantané ${i}`, q(`insert into backups (user_id,created_at,data) values ('${A}', now() + interval '${i} minutes', '{"n":${i}}')`));
await expectOk('Seuls les 5 derniers instantanés sont gardés', q(`select count(*) n from backups`), (r) => count(r) === 5);
await expectOk('Les plus anciens sont ceux qui partent (reste 3 à 7)', q(`select min((data->>'n')::int) m from backups`), (r) => Number(r.rows[0].m) === 3);
await expectDenied('A ne peut pas modifier un instantané', q(`update backups set data='{}'`));
await expectDenied('A ne peut pas supprimer un instantané à la main', q(`delete from backups`));
await expectDenied('A ne peut pas appeler prune_backups à la main', q(`select prune_backups()`));
await as('authenticated', B);
await expectOk('B ne voit aucun instantané de A', q(`select count(*) n from backups`), (r) => count(r) === 0);
await expectOk('Les instantanés de B sont comptés à part de ceux de A', async () => {
  for (let i = 1; i <= 6; i++) await db.query(`insert into backups (user_id,created_at,data) values ('${B}', now() + interval '${i} minutes', '{}')`);
  return db.query(`select count(*) n from backups`);
}, (r) => count(r) === 5);

// --- Suppression de compte : tout part en cascade (RGPD)
await as(null);
await db.exec(`reset role`);
await expectOk('Supprimer le compte A efface toutes ses lignes', async () => {
  await db.exec(`delete from auth.users where id='${A}'`);
  return db.query(`select (select count(*) from sessions where user_id='${A}') + (select count(*) from cardio_sessions where user_id='${A}') + (select count(*) from profiles where user_id='${A}') + (select count(*) from app_settings where user_id='${A}') + (select count(*) from backups where user_id='${A}') as n`);
}, (r) => count(r) === 0);
await expectOk('…et celles de B sont intactes', q(`select count(*) n from sessions where user_id='${B}'`), (r) => count(r) === 1);

// --- Étape 6 : suppression de son propre compte + liste des inscrits réservée à l'admin
const C = '33333333-3333-3333-3333-333333333333';
const D = '44444444-4444-4444-4444-444444444444';
await as(null);
await db.exec(`reset role`);
await db.exec(`insert into auth.users (id, email) values ('${C}', 'lisa@test.invalid'), ('${D}', 'd@test.invalid')`);
await db.exec(`insert into admins values ('${C}')`);
await db.exec(`insert into profiles (user_id,pseudo,declared_session_count) values ('${C}','lisa',3), ('${D}','dee',2)`);
await db.exec(`insert into sessions (user_id,id,data) values ('${D}','d1','{"secret":1}'), ('${D}','d2','{"secret":2}')`);
await db.exec(`insert into sessions (user_id,id,data,deleted_at) values ('${D}','d3','{}', now())`);

await as('authenticated', D);
await expectOk('D n’est pas administratrice', q(`select is_admin() ok`), (r) => r.rows[0].ok === false);
await expectDenied('D ne peut pas lister les inscrits', q(`select * from admin_list_users()`));
await as('anon');
await expectDenied('Un visiteur non connecté ne peut pas lister les inscrits', q(`select * from admin_list_users()`));
await expectDenied('Un visiteur non connecté ne peut pas supprimer de compte', q(`select delete_my_account()`));
await expectDenied('Un visiteur non connecté ne peut pas appeler is_admin', q(`select is_admin()`));
await as('authenticated', C);
await expectOk('Lisa est administratrice', q(`select is_admin() ok`), (r) => r.rows[0].ok === true);
await expectOk('Lisa voit tous les inscrits avec leur e-mail', q(`select * from admin_list_users()`), (r) => r.rows.length >= 2 && r.rows.some((x) => x.email === 'd@test.invalid'));
await expectOk('Le nombre de séances du cloud ignore les séances supprimées', q(`select cloud_session_count n from admin_list_users() where email='d@test.invalid'`), (r) => count(r) === 2);
await expectOk('La liste ne contient aucun contenu de séance', q(`select * from admin_list_users() limit 1`), (r) => !JSON.stringify(r.rows).includes('secret') && !('data' in r.rows[0]));
await expectOk('Lisa ne peut toujours pas lire directement les séances de D', q(`select count(*) n from sessions where user_id='${D}'`), (r) => count(r) === 0);
await expectOk('Lisa lit les statistiques d’usage', q(`select admin_usage_stats() s`), (r) => r.rows[0].s.sessions_total === 3 && r.rows[0].s.accounts === 2);
await expectOk('Les statistiques ne contiennent ni e-mail ni contenu de séance', q(`select admin_usage_stats()::text t`), (r) => !/test\.invalid|secret/.test(r.rows[0].t));
await db.exec(`reset role`);
await db.exec(`insert into app_settings (user_id, data) values ('${D}', '{"experienceMode":"simple","rpeLevel":"best","forceExercises":["Squat"]}')`);
await db.exec(`insert into sessions (user_id,id,session_date,program_name,data) values ('${D}','d4', to_char(current_date - 1, 'YYYY-MM-DD'), 'Programme prive',
  '{"duration":47,"sets":[{"exerciseName":"Squat ","completed":true,"rpe":8.5},{"exerciseName":"squat","completed":true,"rpe":9}]}')`);
await db.exec(`insert into app_events (user_id,name,detail) values ('${D}','app_open',null), ('${D}','tab_view','stats'), ('${D}','session_start',null), ('${D}','feature_use','warmup')`);
await as('authenticated', C);
await expectOk('Totaux : onglets, fonctions, exercices regroupés, séances sans suite', q(`select admin_usage_stats() s`), (r) => {
  const s = r.rows[0].s;
  return s.tabs_30d[0].name === 'stats' && s.tabs_30d[0].views === 1 && s.features_30d[0].detail === 'warmup' && s.exercises_30d.length === 1 && s.exercises_30d[0].sets === 2
    && s.sessions_started_30d === 1 && s.sessions_unfinished_30d === 1;
});
await expectOk('Les totaux ne désignent personne (ni pseudo, ni identifiant, ni RPE, ni programme)', q(`select admin_usage_stats()::text t`), (r) => !/dee|lisa|44444444|33333333|rpe|Programme prive|"mode/i.test(r.rows[0].t));
await expectOk('Par personne : seulement compte, version, ouverture, séances et sauvegarde', q(`select admin_people() s`), (r) => {
  const p = r.rows[0].s.people.find((x) => x.pseudo === 'dee');
  return JSON.stringify(Object.keys(p).sort()) === JSON.stringify(['app_version', 'cardio_days', 'cardio_total', 'created_at', 'days', 'declared_session_count', 'email', 'import_completed_at', 'last_seen_at', 'last_sync_at', 'pseudo', 'sessions_total', 'user_id'])
    && p.sessions_total === 3 && p.days.length === 1 && Object.keys(p.days[0]).join() === 'd' && !!p.last_seen_at;
});
await expectOk('Par personne : ni RPE, ni programme, ni exercice, ni réglage', q(`select admin_people()::text t`), (r) => !/rpe|Programme prive|squat|simple|"min"|"sets"/i.test(r.rows[0].t));
await db.exec(`reset role`);
await db.exec(`insert into app_events (user_id,name,detail,created_at) values ('${D}','app_open','vieux', now() - interval '91 days'), ('${C}','app_open','a-lisa', now())`);
await as('authenticated', C);
await expectOk('Journal d’une personne : ses actions dans l’ordre, 90 jours, sans celles des autres', q(`select admin_person_log('${D}') s`), (r) =>
  r.rows[0].s.events.map((e) => e.detail ?? e.name).join() === 'app_open,stats,session_start,warmup' && r.rows[0].s.events.every((e) => Object.keys(e).sort().join() === 'at,detail,name,version'));
await as('authenticated', D);
await expectDenied('D ne peut pas lire le journal d’une personne, même le sien', q(`select admin_person_log('${D}')`));
await as('anon');
await expectDenied('Un visiteur non connecté ne peut pas lire le journal d’une personne', q(`select admin_person_log('${D}')`));
await as('authenticated', C);
for (const f of ['admin_user_habits', 'admin_user_programs']) await expectOk(`${f} n’existe plus`, q(`select count(*) n from pg_proc where proname = '${f}'`), (r) => count(r) === 0);
await as('authenticated', D);
await expectDenied('D ne peut pas lire la liste détaillée', q(`select admin_people()`));
await as('anon');
await expectDenied('Un visiteur non connecté ne peut pas lire la liste détaillée', q(`select admin_people()`));
await as('authenticated', D);
await expectDenied('D ne peut pas lire les statistiques d’usage', q(`select admin_usage_stats()`));
await as('anon');
await expectDenied('Un visiteur non connecté ne peut pas lire les statistiques d’usage', q(`select admin_usage_stats()`));
// --- Journal des erreurs
await as('authenticated', D);
await expectOk('D enregistre une erreur à son nom', q(`insert into app_errors (message, screen, app_version) values ('TypeError: x is undefined', 'Séance', '2.30.0') returning 1`), (r) => r.rows.length === 1);
await expectDenied('D ne peut pas écrire une erreur au nom de quelqu’un d’autre', q(`insert into app_errors (user_id, message) values ('${C}', 'faux')`));
await expectDenied('D ne peut pas relire les erreurs', q(`select * from app_errors`));
await expectDenied('D ne peut pas lire le journal admin', q(`select admin_error_log()`));
await expectDenied('Message vide refusé', q(`insert into app_errors (message) values ('')`));
await expectOk('50 erreurs par jour au maximum', async () => { for (let i = 0; i < 60; i++) { try { await db.query(`insert into app_errors (message) values ('boucle ${i}')`); } catch { /* limite atteinte */ } } await db.exec(`reset role`); return db.query(`select count(*) n from app_errors where user_id='${D}'`); }, (r) => count(r) === 50);
await as('anon');
await expectDenied('Un visiteur ne peut pas écrire d’erreur', q(`insert into app_errors (user_id, message) values ('${D}', 'x')`));
await as('authenticated', C);
await expectOk('Lisa lit le journal avec le pseudo', q(`select admin_error_log() s`), (r) => r.rows[0].s.total_30d === 50 && r.rows[0].s.recent[0].pseudo === 'dee' && !JSON.stringify(r.rows[0].s).includes('test.invalid'));
await as('authenticated', D);
await expectOk('D supprime son compte', async () => { await db.query(`select delete_my_account()`); await db.exec(`reset role`); return db.query(`select (select count(*) from auth.users where id='${D}') + (select count(*) from profiles where user_id='${D}') + (select count(*) from sessions where user_id='${D}') as n`); }, (r) => count(r) === 0);
await expectOk('…le compte de Lisa est intact', q(`select count(*) n from auth.users where id='${C}'`), (r) => count(r) === 1);
await as('authenticated', B);
await expectOk('B supprime son compte sans toucher à Lisa', async () => { await db.query(`select delete_my_account()`); await db.exec(`reset role`); return db.query(`select count(*) n from auth.users where id in ('${B}','${C}')`); }, (r) => count(r) === 1);

console.log(`\n${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
