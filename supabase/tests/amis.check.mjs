// Règles d'accès du partage entre amis, sur un vrai Postgres en mémoire (PGlite). Code de sortie 1 au moindre échec.
import { PGlite } from '@electric-sql/pglite';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = new PGlite({ extensions: { fuzzystrmatch } });
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create schema extensions; grant usage on schema extensions to anon, authenticated;
  create table auth.users (id uuid primary key, email varchar, created_at timestamptz default now(), instance_id uuid, aud text, role text, confirmation_token text, recovery_token text, email_change text, email_change_token_new text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  -- Imitation minimale de Supabase Realtime (canaux privés).
  create schema realtime; grant usage on schema realtime to authenticated;
  create table realtime.messages (id uuid default gen_random_uuid(), topic text, extension text, payload jsonb, event text, private boolean);
  alter table realtime.messages enable row level security; grant select, insert on realtime.messages to authenticated;
  create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
    $$ insert into realtime.messages (payload, event, topic, private, extension) values (payload, event, topic, private, 'broadcast') $$;
`);
for (const f of readdirSync(path.join(root, 'migrations')).filter((n) => n.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(path.join(root, 'migrations', f), 'utf8'));
}
const id = (n) => `${n}0000000-0000-4000-8000-000000000000`;
const [A, B, C] = [id(1), id(2), id(3)];
for (const [u, name] of [[A, 'ana'], [B, 'bob'], [C, 'cyn']]) {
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
check('C ne reçoit plus la liste de tous les comptes', (await rows(`select pseudo from people()`)).map((r) => r.pseudo).join() === 'cyn');
const found = await rows(`select * from search_people('Ana')`);
check('C voit seulement pseudo et nombre d’amis', found.length === 1 && found[0].friend_count == 1 && Object.keys(found[0]).join() === 'user_id,pseudo,friend_count');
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
await denied('Un visiteur sans compte ne peut pas chercher', `select * from search_people('Ana')`);
await denied('Un visiteur sans compte est refusé sur les séances', `select * from posts`);

// Notifications : abonnements et cloches à soi seulement, journal réservé à la fonction d'envoi.
await as(A);
await db.query(`select save_subscription('https://push.test/a', 'k', 's')`);
check('A voit son abonnement', (await rows('select 1 from push_subscriptions')).length === 1);
await as(B);
check('B ne voit pas l’abonnement de A', (await rows('select 1 from push_subscriptions')).length === 0);
await denied('B ne peut pas écrire une cloche au nom de A', `insert into bells values ('${A}', '${B}')`);
await denied('Le journal d’envoi est fermé aux comptes', `select * from push_log`);

// Direct : un signal vide à l'auteur et à ses amis, à personne d'autre.
const signals = async (user, sql) => {
  await db.exec('reset role; delete from realtime.messages');
  await as(user); await db.query(sql);
  await db.exec('reset role');
  return (await rows('select topic, payload, private from realtime.messages order by topic'));
};
await db.exec(`reset role; insert into friendships (user_a,user_b,accepted) values ('${A}','${B}',true)`);
const topics = (r) => r.map((x) => x.topic).join();
const both = `amis:${A},amis:${B}`;
const added = await signals(A, `insert into posts (user_id,id,post_date,data) values ('${A}','d1','2026-12-20','{"t":1}'), ('${A}','d2','2026-12-20','{"t":1}')`);
check('Séance publiée : un seul signal pour A et pour son amie B, pas pour C', topics(added) === both);
check('Le signal est privé et ne contient rien', added.every((x) => x.private && JSON.stringify(x.payload) === '{}'));
const upsert = (t) => `insert into posts (user_id,id,post_date,data) values ('${A}','d1','2026-12-20','{"t":${t}}') on conflict (user_id,id) do update set data = excluded.data, post_date = excluded.post_date`;
check('Séance renvoyée à l’identique : aucun signal', (await signals(A, upsert(1))).length === 0);
check('Séance corrigée : signal', topics(await signals(A, upsert(2))) === both);
check('Commentaire de B : signal', topics(await signals(B, `insert into comments (post_user,post_id,user_id,body) values ('${A}','d1','${B}','Top')`)) === both);
check('J’aime de B : signal', topics(await signals(B, `insert into likes (post_user,post_id,user_id) values ('${A}','d1','${B}')`)) === both);
check('J’aime sur le commentaire : signal', topics(await signals(A, `insert into comment_likes (comment_id,user_id) select id,'${A}' from comments where body='Top'`)) === both);
check('Commentaire effacé : signal', topics(await signals(B, `delete from comments where body='Top'`)) === both);
check('Séance effacée : signal', topics(await signals(A, `delete from posts where id='d2'`)).includes(both));
const hears = async (user, topic) => {
  await as(user); await db.exec(`select set_config('realtime.topic','${topic}', false)`);
  return (await rows('select 1 from realtime.messages')).length > 0;
};
check('B entend son canal', await hears(B, `amis:${B}`));
check('B ne peut pas écouter le canal de A', !(await hears(B, `amis:${A}`)));
check('C ne peut pas écouter le canal de A', !(await hears(C, `amis:${A}`)));
await denied('Un compte ne peut rien émettre sur un canal', `insert into realtime.messages (topic,extension) values ('amis:${A}','broadcast')`);
await denied('Un compte ne peut pas appeler la fonction de signal', `select ping_friends(array['${A}']::uuid[])`);
await db.exec(`reset role; create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$ begin raise exception 'panne'; end $$`);
await as(B); await db.query(`insert into comments (post_user,post_id,user_id,body) values ('${A}','d1','${B}','Malgré la panne')`);
check('Direct en panne : le commentaire est quand même enregistré', (await rows(`select 1 from comments where body='Malgré la panne'`)).length === 1);
await db.exec(`reset role; delete from posts where id in ('d1','d2'); delete from friendships where user_a='${A}' and user_b='${B}'`);

// Profil des amis : question sur le programme, félicitations, comparaison à gabarit égal.
await db.exec(`insert into friendships (user_a,user_b,accepted) values ('${A}','${B}',true)`);
await as(A);
await db.query(`insert into motivations (from_user,to_user,body,kind) values ('${A}','${B}','Question programme','program')`);
await db.query(`insert into motivations (from_user,to_user,body,kind,ref) values ('${A}','${B}','Squat','bravo','s1:Squat')`);
await denied('Un record ne se félicite qu’une fois', `insert into motivations (from_user,to_user,body,kind,ref) values ('${A}','${B}','Squat','bravo','s1:Squat')`);
await db.query(`insert into friend_strength values ('${A}','{"Squat":3,"Hip thrust":1,"Curl":0.1,"Seule":1}')`);
await as(B);
const prog = (await rows(`select id from motivations where kind='program'`))[0].id, bravo = (await rows(`select id from motivations where kind='bravo'`))[0].id;
await db.query(`insert into motivations (from_user,to_user,body,reply_to) values ('${B}','${A}','Réponse','${prog}')`);
check('On répond à une question sur le programme', (await rows(`select 1 from motivations where reply_to='${prog}'`)).length === 1);
await denied('… une seule fois', `insert into motivations (from_user,to_user,body,reply_to) values ('${B}','${A}','Encore','${prog}')`);
await denied('On ne répond pas à des félicitations', `insert into motivations (from_user,to_user,body,reply_to) values ('${B}','${A}','Merci','${bravo}')`);
await db.query(`insert into friend_strength values ('${B}','{"Squat":2,"Hip thrust":1.005,"Curl":0.2}')`);
check('La place d’une amie à gabarit égal ne se lit pas', (await rows(`select 1 from friend_strength where user_id='${A}'`)).length === 0);
check('Mais on sait qui est devant, et de combien', JSON.stringify((await rows(`select compare_strength('${A}') c`))[0].c) === JSON.stringify({ Curl: 100, Squat: -50, 'Hip thrust': 0 }));
const poids = async (mine, theirs) => {
  await db.exec(`reset role; update friend_strength set data = data || '{"_poids":${mine}}' where user_id='${B}'; update friend_strength set data = data || '{"_poids":${theirs}}' where user_id='${A}'`);
  await as(B);
  return (await rows(`select compare_strength('${A}') c`))[0].c._poids;
};
check('Poids : seulement plus lourd, plus léger ou pareil, jamais de combien', await poids(100, 50) === 1 && await poids(50, 100) === -1 && await poids(60, 60) === 0 && await poids(60, 69) === 0 && await poids(69, 70) === -1);
check('La tranche de 10 kg d’une amie sert au calcul, jamais son poids', (await rows(`select compare_strength('${A}') c`))[0].c._tranche === 70);
check('… sans changer les exercices', JSON.stringify((await rows(`select compare_strength('${A}') - '_poids' - '_tranche' c`))[0].c) === JSON.stringify({ Curl: 100, Squat: -50, 'Hip thrust': 0 }));
await denied('Écrire la place d’une autre : refusé', `update friend_strength set data='{}' where user_id='${A}'`);
await denied('On n’annule pas les félicitations d’une autre', `delete from motivations where kind='bravo'`);
await as(A);
await denied('On n’efface pas une question ni une motivation', `delete from motivations where kind<>'bravo'`);
check('On annule ses propres félicitations', (await db.query(`delete from motivations where kind='bravo'`)).affectedRows === 1);
await db.query(`insert into motivations (from_user,to_user,body,kind,ref) values ('${A}','${B}','Squat','bravo','s1:Squat')`);
await as(C);
check('C (pas amie) ne voit pas l’échange ni la comparaison', (await rows(`select 1 from motivations where kind<>'motivation'`)).length === 0
  && JSON.stringify((await rows(`select compare_strength('${A}') c`))[0].c) === '{}');
await db.exec(`reset role; delete from motivations where kind<>'motivation'; delete from friend_strength; delete from friendships where user_a='${A}' and user_b='${B}'`);

// Les faux profils s'installent sans erreur et deux fois de suite.
await db.exec('reset role');
const seed = readFileSync(path.join(root, 'seed', 'faux-profils.sql'), 'utf8');
await db.exec(seed); await db.exec(seed);
const rich = readFileSync(path.join(root, 'seed', 'faux-profils-enrichis.sql'), 'utf8');
await db.exec(rich); await db.exec(rich);
await as(A);
check('Avec les faux profils, A a 4 amis et 1 demande',
  (await rows(`select accepted, count(*)::int n from friendships where '${A}' in (user_a,user_b) group by accepted order by accepted`)).map((r) => r.n).join() === '1,4');
check('Faux profils enrichis : programme visible, une question et un bravo reçus une seule fois',
  (await rows(`select 1 from friend_stats where data->'program' is not null`)).length === 4 && (await rows(`select 1 from motivations where kind<>'motivation' and to_user='${A}'`)).length === 2);
check('A voit leurs séances', (await rows(`select 1 from posts where user_id <> '${A}'`)).length >= 8);

// Pseudo unique, sans espace, et recherche tolérante.
await db.exec("reset role; delete from auth.users where id::text like 'f0000000%'"); // les faux profils ont les mêmes pseudos
// Comptes d'avant la règle : leur espace reste.
await db.exec('alter table profiles disable trigger profiles_pseudo_rules');
const names = { 5: 'Léa Martin', 6: 'Thomas', 7: 'Léana', 8: 'max_power' };
for (const [n, name] of Object.entries(names)) await db.exec(`insert into auth.users (id) values ('${id(n)}'); insert into profiles (user_id, pseudo) values ('${id(n)}', '${name}')`);
await db.exec('alter table profiles enable trigger profiles_pseudo_rules');
await db.exec(`insert into auth.users (id) values ('${id(9)}'); insert into friendships (user_a,user_b,accepted) values ('${id(5)}','${id(6)}',true), ('${id(6)}','${id(7)}',true); insert into friendships (user_a,user_b) values ('${id(8)}','${id(5)}')`);
// Mêmes exemples que src/lib/pseudo.test.ts.
for (const p of ['lea', 'lea.dioc', 'max_power', '_lea_', 'l3a', 'administre']) check(`Règles : « ${p} » accepté`, (await db.query('select public.pseudo_valid($1) v', [p])).rows[0].v === true);
for (const p of ['alice moreau', 'Léa', 'lea-d', 'lea🔥', '.lea', 'lea.', 'le..a', 'le', '12345', '___', 'admin', 's.upport', 'contact', 'officiel_', 'muscu', 'muscu.lisa', 'musculisa_fr', '', 'a'.repeat(31)]) {
  check(`Règles : « ${p} » refusé`, (await db.query('select public.pseudo_valid($1) v', [p])).rows[0].v === false);
  await as(id(9));
  await denied(`Compte créé avec « ${p} » : refusé par la base`, `insert into profiles (user_id, pseudo) values ('${id(9)}', '${p}')`);
  await db.exec('reset role');
}
await as(id(9));
await denied('Pseudo déjà pris (majuscules, accents, espaces ignorés) : refusé', `insert into profiles (user_id, pseudo) values ('${id(9)}', 'THÔMAS')`);
await denied('Nouveau pseudo avec un espace : refusé', `insert into profiles (user_id, pseudo) values ('${id(9)}', 'alice moreau')`);
await db.query(`insert into profiles (user_id, pseudo) values ('${id(9)}', 'alice.moreau')`);
check('Avec un point : accepté', (await rows(`select pseudo from profiles`))[0].pseudo === 'alice.moreau');
await denied('Changer pour un pseudo avec un espace : refusé', `update profiles set pseudo='alice m' where user_id='${id(9)}'`);
await as(id(5));
check('Un ancien pseudo avec un espace : ses sauvegardes passent toujours',
  (await db.query(`insert into profiles (user_id, pseudo, app_version) values ('${id(5)}', 'Léa Martin', '3') on conflict (user_id) do update set pseudo = excluded.pseudo, app_version = excluded.app_version`)).affectedRows === 1
  && (await db.query(`update profiles set last_sync_at = now() where user_id='${id(5)}'`)).affectedRows === 1);
await as(null, 'anon');
const free = async (p) => (await rows(`select pseudo_available('${p}') a`))[0].a;
check('Avant de créer un compte : pseudo pris ou libre', (await free('lea martin')) === false && (await free('Zoé')) === true);
check('Un caractère invisible ne crée pas un faux jumeau', (await free('Léa\u00adMartin\u202e')) === false);
await denied('Un visiteur ne lit pas les profils', `select * from profiles`);
await as(id(5));
check('Mon propre pseudo reste disponible pour moi', await free('Léa Martin'));
const search = async (q) => (await rows(`select pseudo from search_people('${q}')`)).map((r) => r.pseudo);
check('Le début suffit, sans accent ni majuscule', (await search('LEAN')).includes('Léana'));
check('Une seule lettre suffit', (await search('t')).includes('Thomas'));
check('Un autre mot du pseudo suffit', (await search('pow')).includes('max_power'));
check('Le nom de famille suffit, et le point ne gêne pas', (await search('moreau'))[0] === 'alice.moreau' && (await search('alice moreau'))[0] === 'alice.moreau' && (await search('ALICE_MOR'))[0] === 'alice.moreau');
await as(id(6));
check('Le nom de famille suffit aussi avec un ancien pseudo à espace', (await search('martin'))[0] === 'Léa Martin');
await as(id(5));
check('Une faute de frappe est pardonnée', (await search('tomas')).includes('Thomas') && (await search('tohmas')).includes('Thomas'));
check('Le plus proche en premier', (await search('leana'))[0] === 'Léana');
check('Je ne me trouve pas moi-même', !(await search('lea')).includes('Léa Martin'));
check('Rien à voir : personne', (await search('zzzzzz')).length === 0);
check('Recherche vide, % ou espace : personne', (await search('')).length + (await search('  ')).length + (await search('%')).length === 0);
const known = (await rows(`select pseudo from people()`)).map((r) => r.pseudo).sort().join();
check('L’app reçoit moi, mes amis, leurs amis et mes demandes, personne d’autre', known === ['Léa Martin', 'Thomas', 'Léana', 'max_power'].sort().join());
await denied('Le compteur de recherches est fermé', `select * from search_quota`);
await db.exec(`reset role; update search_quota set used = 300 where user_id='${id(5)}'`);
await as(id(5));
await denied('Trop de recherches dans l’heure : refusé', `select * from search_people('t')`);
await db.exec(`reset role; update search_quota set hour = hour - interval '1 hour' where user_id='${id(5)}'`);
await as(id(5));
check('L’heure suivante, la recherche remarche', (await search('t')).includes('Thomas'));

// Lien d'invitation : amis tout de suite, sans demande.
await as(id(5));
const link = (await rows('select my_invite() c'))[0].c;
check('Mon lien reste le même à chaque envoi', link.length === 20 && (await rows('select my_invite() c'))[0].c === link);
await denied('Personne ne lit la liste des liens', 'select * from invites');
check('Mon propre lien ne me propose pas de devenir mon ami', (await rows(`select * from invite_from('${link}')`)).length === 0);
check('Mon propre lien ne fait rien', (await rows(`select accept_invite('${link}') h`))[0].h === null);
await as(null, 'anon');
const from = await rows(`select * from invite_from('${link}')`);
check('Sans compte, le lien montre qui invite : pseudo et icône seulement', from.length === 1 && from[0].pseudo === 'Léa Martin' && Object.keys(from[0]).join() === 'pseudo,icon,icon_color');
check('Un faux lien ne montre personne', (await rows(`select * from invite_from('00000000000000000000')`)).length === 0);
await denied('Un visiteur ne peut pas accepter', `select accept_invite('${link}')`);
await denied('Un visiteur ne peut pas créer de lien', 'select my_invite()');
await db.exec(`reset role; insert into auth.users (id) values ('${id('c')}'); insert into profiles (user_id, pseudo) values ('${id('c')}', 'invitee')`);
await as(id('c'));
await db.query(`insert into friendships (user_a, user_b) values ('${id('c')}', '${id(5)}')`);
await denied('On ne s’ajoute toujours pas soi-même comme ami', `insert into friendships (user_a, user_b, accepted, via_invite) values ('${id('c')}', '${id(6)}', true, true)`);
const pair = `select accepted, via_invite from friendships where '${id(5)}' in (user_a, user_b) and '${id('c')}' in (user_a, user_b)`;
check('Avec le lien : amis tout de suite, la demande en attente est remplacée', (await rows(`select accept_invite('${link}') h`))[0].h === id(5) && JSON.stringify(await rows(pair)) === '[{"accepted":true,"via_invite":true}]');
check('Déjà amis : le lien ne propose plus rien', (await rows(`select * from invite_from('${link}')`)).length === 0);
await db.query(`select accept_invite('${link}')`);
check('Rouvrir le lien ne crée pas de double', (await rows(pair)).length === 1);
await as(id(5));
await db.query(`delete from friendships where user_a='${id(5)}' and user_b='${id('c')}'`);
await as(id('c'));
check('Retiré de mes amis : l’ancien lien ne permet pas de revenir', (await rows(`select accept_invite('${link}') h`))[0].h === null && (await rows(pair)).length === 0);
await as(id(5));
check('Et j’ai un nouveau lien', (await rows('select my_invite() c'))[0].c !== link);

// Comptes d'avant : renommés par la migration, sans toucher à ceux qui poseraient problème.
await db.exec('reset role; delete from auth.users; alter table profiles disable trigger profiles_pseudo_rules');
const before = { 1: 'Alice Moreau', 2: 'Raphaël', 3: 'max_power', 4: 'B', 5: 'Zoé  Petit', 6: 'zoe.petit', 7: 'Jean-Pierre', 8: 'Søren' };
for (const [n, name] of Object.entries(before)) await db.exec(`insert into auth.users (id) values ('${id(n)}'); insert into profiles (user_id, pseudo) values ('${id(n)}', '${name}')`);
await db.exec('alter table profiles enable trigger profiles_pseudo_rules');
const rename = readFileSync(path.join(root, 'migrations', '20261229010000_regles_pseudo.sql'), 'utf8').match(/^do \$\$[\s\S]*?^end \$\$;/m)[0];
await db.exec(rename);
check('Renommage : espace → point, sans majuscule ni accent ; déjà pris, trop court ou autre signe : inchangé',
  (await rows('select pseudo from profiles order by user_id')).map((r) => r.pseudo).join() === 'alice.moreau,raphael,max_power,B,Zoé  Petit,zoe.petit,Jean-Pierre,Søren');

console.log(`\n${ok} ok, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
