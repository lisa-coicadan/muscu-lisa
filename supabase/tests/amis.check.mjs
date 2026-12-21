// Règles d'accès du partage entre amis, sur un vrai Postgres en mémoire (PGlite). Code de sortie 1 au moindre échec.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email varchar, created_at timestamptz default now(), instance_id uuid, aud text, role text, confirmation_token text, recovery_token text, email_change text, email_change_token_new text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
for (const f of readdirSync(path.join(root, 'migrations')).filter((n) => n.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(path.join(root, 'migrations', f), 'utf8'));
}
const id = (n) => `${n}0000000-0000-4000-8000-000000000000`;
const [A, B, C] = [id(1), id(2), id(3)];
for (const [u, name] of [[A, 'Ana'], [B, 'Bo'], [C, 'Cy']]) {
  await db.exec(`insert into auth.users (id) values ('${u}'); insert into profiles (user_id, pseudo) values ('${u}', '${name}')`);
}
let ko = 0, ok = 0;
const as = async (u, role = 'authenticated') => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${u ?? ''}', false); set role ${role}`);
};
const rows = async (sql) => (await db.query(sql)).rows;
const check = (name, cond) => { if (cond) { ok++; console.log('ok  ', name); } else { ko++; console.log('FAIL', name); } };
const denied = async (name, sql) => {
  try { const r = await db.query(sql); check(name, r.affectedRows === 0); } catch { check(name, true); }
};

await as(A);
await db.query(`insert into posts (user_id,id,post_date,data) values ('${A}','s1','2026-12-10','{}')`);
await db.query(`insert into posts (user_id,id,post_date,data,visible) values ('${A}','s2','2026-12-11','{}', false)`);
await db.query(`insert into friend_stats (user_id,data) values ('${A}','{}')`);
await db.query(`insert into sessions (user_id,id,data) values ('${A}','s1','{"mood":"privé"}')`);
await denied('A ne peut pas se déclarer amie de B sans son accord', `insert into friendships (user_a,user_b,accepted) values ('${A}','${B}',true)`);
await db.query(`insert into friendships (user_a,user_b) values ('${A}','${B}')`);
await denied('A ne peut pas accepter sa propre demande', `update friendships set accepted=true where user_a='${A}'`);

await as(B);
check('Avant acceptation, B ne voit aucune séance de A', (await rows(`select 1 from posts`)).length === 0);
await denied('Pas de demande en double dans l’autre sens', `insert into friendships (user_a,user_b) values ('${B}','${A}')`);
await db.query(`update friendships set accepted=true where user_b='${B}'`);
check('Une fois amis, B voit la séance visible et pas la privée', (await rows(`select id from posts`)).map((r) => r.id).join() === 's1');
check('B ne lit toujours PAS la séance complète de A', (await rows(`select 1 from sessions`)).length === 0);
check('B ne lit toujours PAS le profil complet de A', (await rows(`select 1 from profiles where user_id='${A}'`)).length === 0);
check('B voit les chiffres de A', (await rows(`select 1 from friend_stats`)).length === 1);
await db.query(`insert into likes (post_user,post_id,user_id) values ('${A}','s1','${B}')`);
await db.query(`insert into comments (post_user,post_id,user_id,body) values ('${A}','s1','${B}','Bravo')`);
const com = (await rows(`select id from comments`))[0].id;
await denied('B ne peut pas aimer son propre commentaire', `insert into comment_likes (comment_id,user_id) values ('${com}','${B}')`);
await as(A);
await db.query(`insert into comment_likes (comment_id,user_id) values ('${com}','${A}')`);
await denied('A ne peut pas aimer deux fois le même commentaire', `insert into comment_likes (comment_id,user_id) values ('${com}','${A}')`);
await as(B);
await denied('B ne peut pas aimer un commentaire au nom de A', `insert into comment_likes (comment_id,user_id) values ('${com}','${A}')`);
check('B voit qui aime son commentaire, et quand', (await rows(`select user_id, created_at from comment_likes`)).filter((r) => r.user_id === A && r.created_at).length === 1);
await denied('B ne peut pas retirer le cœur de A', `delete from comment_likes where user_id='${A}'`);
await denied('B ne peut pas aimer la séance privée', `insert into likes (post_user,post_id,user_id) values ('${A}','s2','${B}')`);
await denied('B ne peut pas signer un commentaire au nom de A', `insert into comments (post_user,post_id,user_id,body) values ('${A}','s1','${A}','faux')`);
await denied('B ne peut pas modifier la séance de A', `update posts set data='{"x":1}' where user_id='${A}'`);
await denied('B ne peut pas effacer la séance de A', `delete from posts where user_id='${A}'`);
await db.query(`insert into motivations (from_user,to_user,body) values ('${B}','${A}','Allez')`);

await as(C);
check('C (pas amie) ne voit ni séance, ni chiffres, ni cœur, ni commentaire, ni motivation',
  (await rows(`select 1 from posts union all select 1 from friend_stats union all select 1 from likes union all select 1 from comments union all select 1 from motivations union all select 1 from friendships`)).length === 0);
check('C voit seulement pseudo et nombre d’amis', (await rows(`select * from people()`)).find((r) => r.pseudo === 'Ana').friend_count == 1);
check('C ne voit pas la liste des amis de A', (await rows(`select * from friends_of('${A}')`)).length === 0);
check('C ne voit pas le cœur du commentaire', (await rows(`select 1 from comment_likes`)).length === 0);
await denied('C ne peut pas aimer un commentaire qu’elle ne voit pas', `insert into comment_likes (comment_id,user_id) values ('${com}','${C}')`);
await denied('C ne peut pas commenter', `insert into comments (post_user,post_id,user_id,body) values ('${A}','s1','${C}','x')`);
await denied('C ne peut pas motiver une non-amie', `insert into motivations (from_user,to_user,body) values ('${C}','${A}','x')`);

await as(A);
const m = (await rows(`select id from motivations`))[0].id;
await db.query(`insert into motivations (from_user,to_user,body,reply_to) values ('${A}','${B}','Ok','${m}')`);
await denied('Une seule réponse par motivation', `insert into motivations (from_user,to_user,body,reply_to) values ('${A}','${B}','Encore','${m}')`);
check('A voit le cœur du commentaire', (await rows(`select 1 from comment_likes`)).length === 1);
check('A voit le cœur et le commentaire', (await rows(`select 1 from likes union all select 1 from comments`)).length === 2);

await as(B);
const reply = (await rows(`select id from motivations where reply_to is not null`))[0].id;
await denied('On ne répond pas à une réponse', `insert into motivations (from_user,to_user,body,reply_to) values ('${B}','${A}','x','${reply}')`);
await db.query(`delete from friendships`);
check('Retiré des amis, B ne voit plus rien de A', (await rows(`select 1 from posts union all select 1 from friend_stats union all select 1 from likes`)).length === 0);

await as(null, 'anon');
await denied('Un visiteur sans compte est refusé sur les cœurs des commentaires', `select * from comment_likes`);
await denied('Un visiteur sans compte est refusé sur l’annuaire', `select * from people()`);
await denied('Un visiteur sans compte est refusé sur les séances', `select * from posts`);

// Notifications : abonnements et cloches à soi seulement, journal réservé à la fonction d'envoi.
await as(A);
await db.query(`select save_subscription('https://push.test/a', 'k', 's')`);
check('A voit son abonnement', (await rows('select 1 from push_subscriptions')).length === 1);
await as(B);
check('B ne voit pas l’abonnement de A', (await rows('select 1 from push_subscriptions')).length === 0);
await denied('B ne peut pas écrire une cloche au nom de A', `insert into bells values ('${A}', '${B}')`);
await denied('Le journal d’envoi est fermé aux comptes', `select * from push_log`);

// Les faux profils s'installent sans erreur et deux fois de suite.
await db.exec('reset role');
const seed = readFileSync(path.join(root, 'seed', 'faux-profils.sql'), 'utf8');
await db.exec(seed); await db.exec(seed);
await as(A);
check('Avec les faux profils, A a 4 amis et 1 demande',
  (await rows(`select accepted, count(*)::int n from friendships where '${A}' in (user_a,user_b) group by accepted order by accepted`)).map((r) => r.n).join() === '1,4');
check('A voit leurs séances', (await rows(`select 1 from posts where user_id <> '${A}'`)).length >= 8);

console.log(`\n${ok} ok, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
