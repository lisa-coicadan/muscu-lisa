-- Base d'ESSAI (muscu-dev) seulement, après faux-profils.sql : programme, muscles, records et charges des faux amis,
-- plus une question sur le programme et des félicitations reçues de Raph. Peut être relancé.
update public.friend_stats s set data = s.data || jsonb_build_object(
  'program', '{"name":"Force hiver","week":6,"sessions":[{"name":"Haut du corps","exercises":[{"name":"Développé couché","plan":"4 × 6"},{"name":"Rowing haltère","plan":"4 × 10"},{"name":"Curl biceps","plan":"3 × 12"}]},{"name":"Jambes","exercises":[{"name":"Squat","plan":"5/3/1"},{"name":"Hip thrust","plan":"4 × 8"},{"name":"Gainage","plan":"3 × 45 sec"}]}]}'::jsonb,
  'muscles', '{"Dos":12,"Quadriceps":10,"Pectoraux":9,"Épaules":6,"Triceps":5,"Fessiers":5,"Biceps":4}'::jsonb,
  'records', jsonb_build_array(
    jsonb_build_object('id', 'faux:couche', 'name', 'Développé couché', 'line', '3 reps à 80 kg', 'date', current_date - 1),
    jsonb_build_object('id', 'faux:squat', 'name', 'Squat', 'line', '5 reps à 105 kg', 'date', current_date - 6)),
  'lifts', '[{"key":"Squat","w":105,"r":5,"level":"intermediaire","note":60},{"key":"Développé couché","w":80,"r":3,"level":"intermediaire","note":60},{"key":"Soulevé de terre","w":130,"r":2,"level":"intermediaire","note":60},{"key":"Tractions lestées","w":10,"r":5,"level":"intermediaire","note":60},{"key":"Hip thrust","w":100,"r":8},{"key":"Hip thrust barre","w":100,"r":8}]'::jsonb)
from auth.users u where u.id = s.user_id and u.email like '%@faux-profil.invalid';

insert into public.friend_strength (user_id, data)
select u.id, '{"Squat":2.5,"Développé couché":2.5,"Soulevé de terre":2.5,"Tractions lestées":2.5,"Hip thrust":1.551,"Hip thrust barre":1.551}'::jsonb
from auth.users u where u.email like '%@faux-profil.invalid' and exists (select 1 from public.friend_stats s where s.user_id = u.id)
on conflict (user_id) do update set data = excluded.data;

with real as (
  select u.id from auth.users u join public.profiles p on p.user_id = u.id where coalesce(u.email, '') not like '%@faux-profil.invalid'
), sam as (select 'f0000000-0000-4000-8000-000000000001'::uuid as id where exists (select 1 from auth.users where id = 'f0000000-0000-4000-8000-000000000001'))
insert into public.motivations (from_user, to_user, body, kind, ref)
select sam.id, real.id, m.body, m.kind, m.ref from real, sam, (values
  ('Tu fais combien de repos entre tes séries ?', 'program', null), ('Squat, 5 reps à 70 kg', 'bravo', 'faux:essai')) m(body, kind, ref)
where not exists (select 1 from public.motivations x where x.from_user = sam.id and x.to_user = real.id and x.kind = m.kind);
