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
-- Des j'aime et des commentaires entre faux profils et sur toutes les dernières séances, pour voir le rendu.
insert into public.likes (post_user, post_id, user_id)
  select p.user_id, p.id, f.id from public.posts p cross join auth.users f
  where p.post_date > current_date - 10 and f.email like '%@faux-profil.invalid' and f.id <> p.user_id
    and (ascii(right(f.email, 1)) + length(p.id) + length(split_part(f.email, '@', 1))) % 2 = 0
  on conflict do nothing;
insert into public.comments (post_user, post_id, user_id, body, created_at)
  select p.user_id, p.id, f.id, c.body, now() - c.ago
  from public.posts p
  cross join (values ('noa@faux-profil.invalid', 'Belle série !', interval '40 minutes'), ('sam@faux-profil.invalid', 'On y va ensemble la prochaine fois ?', interval '3 hours')) as c(email, body, ago)
  join auth.users f on f.email = c.email
  where p.post_date > current_date - 5 and f.id <> p.user_id
    and not exists (select 1 from public.comments x where x.post_user = p.user_id and x.post_id = p.id and x.user_id = f.id and x.body = c.body);
