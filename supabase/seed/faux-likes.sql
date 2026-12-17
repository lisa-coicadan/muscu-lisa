-- Base d'essai uniquement : des faux profils aiment et commentent les dernières séances des comptes d'essai.
with recentes as (
  select p.user_id, p.id from (
    select user_id, id, row_number() over (partition by user_id order by post_date desc) as rang from public.posts
  ) p join auth.users u on u.id = p.user_id
  where p.rang <= 2 and coalesce(u.email, '') not like '%@faux-profil.invalid'
)
insert into public.likes (post_user, post_id, user_id)
  select r.user_id, r.id, f.id from recentes r
  cross join auth.users f
  where f.email in ('sam@faux-profil.invalid', 'noa@faux-profil.invalid')
  on conflict do nothing;
insert into public.comments (post_user, post_id, user_id, body)
  select p.user_id, p.id, 'f0000000-0000-4000-8000-000000000002', 'Belle séance !'
  from (select distinct on (user_id) user_id, id from public.posts order by user_id, post_date desc) p
  join auth.users u on u.id = p.user_id
  where coalesce(u.email, '') not like '%@faux-profil.invalid';
