-- Partage entre amis. Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa.
-- Principes :
--  * Les tables privées (sessions, cardio_sessions, app_settings, backups, profiles) restent lisibles
--    par leur seul propriétaire : AUCUNE règle existante n'est élargie.
--  * Les amis lisent seulement un RÉSUMÉ publié par l'app (posts, friend_stats), sans ressenti, RPE,
--    notes ni poids du corps.
--  * Tout compte connecté peut voir le pseudo et le nombre d'amis des autres (fonction people()).
--  * Amitié = demande puis acceptation par l'autre personne.

create table public.friendships (
  user_a uuid not null references auth.users (id) on delete cascade, -- a demandé
  user_b uuid not null references auth.users (id) on delete cascade, -- a reçu
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a <> user_b)
);
create unique index friendships_pair on public.friendships (least(user_a, user_b), greatest(user_a, user_b));

create or replace function public.is_friend(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships f where f.accepted
    and ((f.user_a = auth.uid() and f.user_b = other) or (f.user_b = auth.uid() and f.user_a = other)));
$$;

create table public.posts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  post_date date not null,
  data jsonb not null check (pg_column_size(data) < 60000),
  visible boolean not null default true,
  primary key (user_id, id)
);

create table public.friend_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 60000)
);

create table public.likes (
  post_user uuid not null,
  post_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (post_user, post_id, user_id),
  foreign key (post_user, post_id) references public.posts (user_id, id) on delete cascade
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_user uuid not null,
  post_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  foreign key (post_user, post_id) references public.posts (user_id, id) on delete cascade
);

create table public.motivations (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  reply_to uuid references public.motivations (id) on delete cascade,
  created_at timestamptz not null default now()
);
-- Une seule réponse par motivation : pas de messagerie.
create unique index motivations_one_reply on public.motivations (reply_to) where reply_to is not null;

-- La motivation à laquelle je réponds m'était bien adressée par cette personne, et n'est pas elle-même une réponse.
create or replace function public.can_reply(original uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.motivations m
    where m.id = original and m.reply_to is null and m.to_user = auth.uid() and m.from_user = target);
$$;

alter table public.friendships  enable row level security;
alter table public.posts        enable row level security;
alter table public.friend_stats enable row level security;
alter table public.likes        enable row level security;
alter table public.comments     enable row level security;
alter table public.motivations  enable row level security;

revoke all on public.friendships, public.posts, public.friend_stats, public.likes, public.comments, public.motivations
  from anon, authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant update (accepted) on public.friendships to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, update on public.friend_stats to authenticated;
grant select, insert, delete on public.likes to authenticated;
grant select, insert, delete on public.comments to authenticated;
grant select, insert on public.motivations to authenticated;

create policy friendships_read on public.friendships for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));
create policy friendships_ask on public.friendships for insert to authenticated
  with check (user_a = (select auth.uid()) and not accepted);
create policy friendships_accept on public.friendships for update to authenticated
  using (user_b = (select auth.uid())) with check (user_b = (select auth.uid()) and accepted);
create policy friendships_remove on public.friendships for delete to authenticated
  using ((select auth.uid()) in (user_a, user_b));

create policy posts_read on public.posts for select to authenticated
  using (user_id = (select auth.uid()) or (visible and public.is_friend(user_id)));
create policy posts_insert on public.posts for insert to authenticated with check (user_id = (select auth.uid()));
create policy posts_update on public.posts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy posts_delete on public.posts for delete to authenticated using (user_id = (select auth.uid()));

create policy stats_read on public.friend_stats for select to authenticated
  using (user_id = (select auth.uid()) or public.is_friend(user_id));
create policy stats_insert on public.friend_stats for insert to authenticated with check (user_id = (select auth.uid()));
create policy stats_update on public.friend_stats for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Cœurs et commentaires : visibles et possibles seulement sur une séance que je peux voir.
create policy likes_read on public.likes for select to authenticated
  using (exists (select 1 from public.posts p where p.user_id = post_user and p.id = post_id));
create policy likes_add on public.likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.user_id = post_user and p.id = post_id));
create policy likes_remove on public.likes for delete to authenticated using (user_id = (select auth.uid()));

create policy comments_read on public.comments for select to authenticated
  using (exists (select 1 from public.posts p where p.user_id = post_user and p.id = post_id));
create policy comments_add on public.comments for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.user_id = post_user and p.id = post_id));
create policy comments_remove on public.comments for delete to authenticated
  using ((select auth.uid()) in (user_id, post_user));

create policy motivations_read on public.motivations for select to authenticated
  using ((select auth.uid()) in (from_user, to_user));
create policy motivations_send on public.motivations for insert to authenticated
  with check (from_user = (select auth.uid()) and public.is_friend(to_user)
    and (reply_to is null or public.can_reply(reply_to, to_user)));

-- Annuaire : pseudo et nombre d'amis, rien d'autre.
create or replace function public.people()
returns table (user_id uuid, pseudo text, friend_count bigint)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.pseudo,
    (select count(*) from public.friendships f where f.accepted and p.user_id in (f.user_a, f.user_b))
  from public.profiles p
  where auth.uid() is not null and p.pseudo <> ''
  order by p.pseudo;
$$;

-- Liste des amis d'un ami (ou de moi). Vide pour toute autre personne.
create or replace function public.friends_of(who uuid)
returns table (user_id uuid)
language sql stable security definer set search_path = public as $$
  select case when f.user_a = who then f.user_b else f.user_a end
  from public.friendships f
  where f.accepted and who in (f.user_a, f.user_b) and (who = auth.uid() or public.is_friend(who));
$$;

revoke all on function public.is_friend(uuid)       from public, anon, authenticated;
revoke all on function public.can_reply(uuid, uuid) from public, anon, authenticated;
revoke all on function public.people()              from public, anon, authenticated;
revoke all on function public.friends_of(uuid)      from public, anon, authenticated;
grant execute on function public.is_friend(uuid)       to authenticated;
grant execute on function public.can_reply(uuid, uuid) to authenticated;
grant execute on function public.people()              to authenticated;
grant execute on function public.friends_of(uuid)      to authenticated;
