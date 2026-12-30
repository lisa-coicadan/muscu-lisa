-- Amis : on ne reçoit plus la liste de tous les comptes ; on cherche quelqu'un par son pseudo, et un pseudo est unique.
-- Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa.
create extension if not exists fuzzystrmatch with schema extensions;

-- Forme comparée d'un pseudo : sans majuscules, accents, espaces ni caractères invisibles.
create or replace function public.pseudo_key(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(lower(normalize(coalesce(p, ''), NFKD)), '[\u00ad\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u2069\u3164\ufe00-\ufe0f\ufeff[:space:]]', '', 'g');
$$;

-- Deux comptes ne peuvent pas avoir le même pseudo.
create unique index profiles_pseudo_unique on public.profiles (public.pseudo_key(pseudo)) where public.pseudo_key(pseudo) <> '';

-- Pas d'espace dans un nouveau pseudo (« alice.moreau » ou « alice_moreau »). Les comptes d'avant gardent le leur :
-- seul un pseudo nouveau ou changé est refusé, jamais une sauvegarde qui renvoie le même.
create or replace function public.pseudo_no_space()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.pseudo ~ '[[:space:]]' and not exists (
    select 1 from public.profiles x where x.user_id = new.user_id and x.pseudo = new.pseudo) then
    raise exception 'pseudo_space' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger profiles_pseudo_no_space before insert or update of pseudo on public.profiles
  for each row execute function public.pseudo_no_space();
revoke all on function public.pseudo_no_space() from public, anon, authenticated;

-- Demandé avant la création du compte, donc sans être connecté : répond seulement oui ou non.
create or replace function public.pseudo_available(p text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles x
    where public.pseudo_key(x.pseudo) = public.pseudo_key(left(p, 60)) and public.pseudo_key(x.pseudo) <> ''
      and x.user_id is distinct from auth.uid());
$$;

-- Annuaire réduit aux personnes dont l'app doit afficher le nom : moi, mes amis et demandes, les amis de mes amis,
-- et celles qui ont aimé, commenté ou écrit quelque chose que je peux lire.
create or replace function public.people()
returns table (user_id uuid, pseudo text, friend_count bigint)
language sql stable security definer set search_path = public as $$
  with friends as (
    select case when f.user_a = auth.uid() then f.user_b else f.user_a end as id
    from public.friendships f where f.accepted and auth.uid() in (f.user_a, f.user_b)
  ), seen_posts as (
    select p.user_id, p.id from public.posts p
    where p.user_id = auth.uid() or (p.visible and p.user_id in (select id from friends))
  ), known as (
    select auth.uid() as id
    union select f.user_a from public.friendships f where f.user_b = auth.uid()
    union select f.user_b from public.friendships f where f.user_a = auth.uid()
    union select f.user_a from public.friendships f where f.accepted and f.user_b in (select id from friends)
    union select f.user_b from public.friendships f where f.accepted and f.user_a in (select id from friends)
    union select l.user_id from public.likes l join seen_posts s on s.user_id = l.post_user and s.id = l.post_id
    union select c.user_id from public.comments c join seen_posts s on s.user_id = c.post_user and s.id = c.post_id
    union select cl.user_id from public.comment_likes cl join public.comments c on c.id = cl.comment_id
      join seen_posts s on s.user_id = c.post_user and s.id = c.post_id
    union select m.from_user from public.motivations m where m.to_user = auth.uid()
    union select m.to_user from public.motivations m where m.from_user = auth.uid()
  )
  select p.user_id, p.pseudo,
    (select count(*) from public.friendships f where f.accepted and p.user_id in (f.user_a, f.user_b))
  from public.profiles p
  where auth.uid() is not null and p.pseudo <> '' and p.user_id in (select id from known)
  order by p.pseudo;
$$;

-- Compteur de recherches par heure, contre les robots. Personne n'y accède directement.
create table public.search_quota (
  user_id uuid primary key references auth.users (id) on delete cascade,
  hour timestamptz not null,
  used int not null
);
alter table public.search_quota enable row level security;
revoke all on public.search_quota from public, anon, authenticated;

-- Recherche au fil de la frappe : début du pseudo, puis début d'un mot, puis milieu, puis faute de frappe.
-- Rend le pseudo et le nombre d'amis, rien d'autre ; 20 personnes au plus.
create or replace function public.search_people(q text)
returns table (user_id uuid, pseudo text, friend_count bigint)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  -- Points, tirets et soulignés ne comptent pas : « alice moreau » et « moreau » trouvent « alice.moreau ».
  k text := translate(public.pseudo_key(left(q, 60)), '._-', '');
  n int := char_length(k);
  -- Fautes acceptées : aucune sous 3 lettres, une jusqu'à 5, deux au-delà.
  slack int := case when n < 3 then -1 when n < 6 then 1 else 2 end;
  total int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if k = '' then return; end if;
  insert into public.search_quota as s (user_id, hour, used) values (auth.uid(), date_trunc('hour', now()), 1)
    on conflict (user_id) do update set used = case when s.hour = excluded.hour then s.used + 1 else 1 end, hour = excluded.hour
    returning s.used into total;
  if total > 300 then raise exception 'too_many_searches'; end if;
  return query
  select r.user_id, r.pseudo,
    (select count(*) from public.friendships f where f.accepted and r.user_id in (f.user_a, f.user_b))
  from (
    select p.user_id, p.pseudo, x.key,
      case
        when x.key = k then 0
        when starts_with(x.key, k) then 1
        when exists (select 1 from unnest(x.words) w where starts_with(w, k)) then 2
        when n >= 2 and strpos(x.key, k) > 0 then 3
        when slack > 0 and exists (
          select 1 from unnest(x.words || x.key) w, generate_series(n - 1, n + 1) len
          where extensions.levenshtein(left(w, len), k) <= slack) then 4
      end as rank
    from public.profiles p
    cross join lateral (select translate(public.pseudo_key(p.pseudo), '._-', '') as key,
      array(select public.pseudo_key(w) from regexp_split_to_table(p.pseudo, '[[:space:]._-]+') w) as words) x
    where p.user_id <> auth.uid() and x.key <> ''
  ) r
  where r.rank is not null
  order by r.rank, char_length(r.key), r.key
  limit 20;
end $$;

revoke all on function public.pseudo_key(text)       from public, anon, authenticated;
revoke all on function public.pseudo_available(text) from public, anon, authenticated;
revoke all on function public.search_people(text)    from public, anon, authenticated;
-- L'index unique calcule pseudo_key au nom de la personne qui enregistre son profil.
grant execute on function public.pseudo_key(text)       to authenticated, service_role;
grant execute on function public.pseudo_available(text) to anon, authenticated;
grant execute on function public.search_people(text)    to authenticated;
