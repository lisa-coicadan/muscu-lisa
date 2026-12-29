-- Faux profils pour essayer l'onglet Amis. BASE D'ESSAI (muscu-dev) UNIQUEMENT, jamais la production.
-- Personnes inventées, sans mot de passe : aucune ne peut se connecter. Relançable sans doublon.
-- Effacer : delete from auth.users where email like '%@faux-profil.invalid';
do $$
begin
  if (select count(*) from auth.users where coalesce(email, '') not like '%@faux-profil.invalid') > 15 then
    raise exception 'Trop de vrais comptes : ceci ne ressemble pas à la base d''essai.';
  end if;
end $$;

delete from auth.users where email like '%@faux-profil.invalid';

create temporary table faux (uid uuid, name text, muscu int, cardio int, days int[]);
insert into faux values
  ('f0000000-0000-4000-8000-000000000001', 'Raph', 4, 2, '{0,1,2,4,7,8,9,11,14,16}'),
  ('f0000000-0000-4000-8000-000000000002', 'Alice', 3, 0, '{1,3,5,8,10}'),
  ('f0000000-0000-4000-8000-000000000003', 'Léa', 2, 2, '{1,6,8,13}'),
  ('f0000000-0000-4000-8000-000000000004', 'Jessica', 2, 1, '{16,19}'),
  ('f0000000-0000-4000-8000-000000000005', 'Thomas', 3, 1, '{9,12}'),
  ('f0000000-0000-4000-8000-000000000006', 'Basile', 3, 1, '{2,5}');

-- Les champs de jeton sont vides et non « null » : sinon Supabase n'arrive plus à lister les utilisateurs.
insert into auth.users (id, email, instance_id, aud, role, confirmation_token, recovery_token, email_change, email_change_token_new)
  select uid, lower(name) || '@faux-profil.invalid', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', '', '', '' from faux;
insert into public.profiles (user_id, pseudo) select uid, translate(lower(name), 'é', 'e') from faux
  on conflict (user_id) do update set pseudo = excluded.pseudo;

insert into public.posts (user_id, id, post_date, data)
select f.uid, 'faux-' || d.day, current_date - d.day,
  case when d.i % 3 = 0 and f.cardio > 0 then
    jsonb_build_object('kind', 'c', 'title', 'Footing', 'duration', 31, 'distanceKm', 5.2)
  else
    jsonb_build_object('kind', 'm', 'title', 'Full body', 'duration', 58, 'reps', 126, 'tonnage', 6240,
      'record', case when d.i = 1 then 'Développé couché' end,
      -- Cardio en fin de séance (duration le comprend) : une machine différente par ami, sans rien une fois sur trois.
      'cardio', case when d.i % 3 = 2 then null else case f.name
        when 'Raph' then jsonb_build_array(jsonb_build_object('machine', 'Escaliers', 'durationMinutes', 10 + d.i, 'level', 7))
        when 'Alice' then jsonb_build_array(jsonb_build_object('machine', 'Rameur', 'durationMinutes', 8, 'distanceKm', 2))
        when 'Léa' then jsonb_build_array(jsonb_build_object('machine', 'Tapis', 'durationMinutes', 15, 'distanceKm', 1.9), jsonb_build_object('machine', 'Escaliers', 'durationMinutes', 10, 'level', 5))
        when 'Jessica' then jsonb_build_array(jsonb_build_object('machine', 'Autre', 'customLabel', 'Corde à sauter', 'durationMinutes', 5))
        when 'Basile' then jsonb_build_array(jsonb_build_object('machine', 'Vélo', 'durationMinutes', 25, 'distanceKm', 9.5))
        else jsonb_build_array(jsonb_build_object('machine', 'Elliptique', 'durationMinutes', 20, 'level', 9)) end end,
      'compare', jsonb_build_object('verdict', 'better', 'volume', 6, 'rm', 2),
      'blocks', jsonb_build_array(
        jsonb_build_object('items', jsonb_build_array(jsonb_build_object('name', 'Développé couché', 'equipment', 'Barre', 'method', '5/3/1',
          'lines', jsonb_build_array('5 reps à 60 kg', '3 reps à 70 kg', '3 reps à 80 kg'), 'pct', 4))),
        jsonb_build_object('items', jsonb_build_array(jsonb_build_object('name', 'Rowing', 'equipment', 'Haltères', 'unilateral', true,
          'lines', jsonb_build_array('3 × 10 reps à 26 kg'), 'pct', 5))),
        jsonb_build_object('superset', true, 'items', jsonb_build_array(
          jsonb_build_object('name', 'Élévations latérales', 'equipment', 'Haltères', 'lines', jsonb_build_array('3 × 15 reps à 10 kg')),
          jsonb_build_object('name', 'Triceps', 'equipment', 'Poulie', 'lines', jsonb_build_array('3 × 12 reps à 25 kg'))))))
  end
from faux f, lateral unnest(f.days) with ordinality as d(day, i);

insert into public.friend_stats (user_id, data)
select f.uid, jsonb_build_object('muscuGoal', f.muscu, 'cardioGoal', f.cardio, 'sessions', 40 + f.muscu * 20,
  'tonnage', 120000 + f.muscu * 60000, 'distanceKm', f.cardio * 40,
  -- Comme dans l'app : à partir de 20 min, le cardio de fin de séance compte aussi comme une activité cardio.
  'done', (select jsonb_agg(jsonb_build_object('d', x.post_date, 'k', x.k)) from (
    select p.post_date, p.data ->> 'kind' as k from public.posts p where p.user_id = f.uid
    union all
    select p.post_date, 'c' from public.posts p where p.user_id = f.uid and jsonb_typeof(p.data -> 'cardio') = 'array'
      and (select sum((c ->> 'durationMinutes')::numeric) from jsonb_array_elements(p.data -> 'cardio') c) >= 20) x),
  'pins', jsonb_build_array(
    jsonb_build_array('Meilleur 1RM estimé', 'Squat · 122 kg'),
    jsonb_build_array('Dernier record', 'Développé couché · 80 kg × 3', true),
    jsonb_build_array('Exercice favori', 'Développé couché · 64 fois')))
from faux f;

-- Chaque vrai compte d'essai : ami avec Raph, Alice, Léa et Jessica ; Thomas lui envoie une demande ; Raph le motive.
with real as (
  select u.id from auth.users u join public.profiles p on p.user_id = u.id
  where coalesce(u.email, '') not like '%@faux-profil.invalid'
)
insert into public.friendships (user_a, user_b, accepted)
  select f.uid, real.id, f.name <> 'Thomas' from real, faux f where f.name <> 'Basile';
insert into public.motivations (from_user, to_user, body)
  select 'f0000000-0000-4000-8000-000000000001', u.id, 'Allez, on y va jeudi ?'
  from auth.users u join public.profiles p on p.user_id = u.id
  where coalesce(u.email, '') not like '%@faux-profil.invalid';
drop table faux;
