-- Profil des amis : question ou conseil sur le programme, félicitations, « Qui est le plus fort ? ».
-- Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa.
-- À appliquer AVANT d'envoyer l'app : elle lit les colonnes kind et ref.

alter table public.motivations
  add column kind text not null default 'motivation' check (kind in ('motivation', 'program', 'bravo')),
  add column ref text check (char_length(ref) <= 200),
  add constraint motivations_bravo check (kind <> 'bravo' or (ref is not null and reply_to is null));
-- Un record ne se félicite qu'une fois.
create unique index motivations_one_bravo on public.motivations (from_user, to_user, ref) where kind = 'bravo';

-- On ne répond ni à une réponse, ni à des félicitations.
create or replace function public.can_reply(original uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.motivations m
    where m.id = original and m.reply_to is null and m.kind <> 'bravo' and m.to_user = auth.uid() and m.from_user = target);
$$;

-- Ma place à gabarit égal, calculée avec mon poids puis arrondie par l'app : lisible par moi seule. Les amis n'en obtiennent que « qui est devant ».
create table public.friend_strength (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000)
);
alter table public.friend_strength enable row level security;
revoke all on public.friend_strength from anon, authenticated;
grant select, insert, update on public.friend_strength to authenticated;
create policy strength_read on public.friend_strength for select to authenticated using (user_id = (select auth.uid()));
create policy strength_insert on public.friend_strength for insert to authenticated with check (user_id = (select auth.uid()));
create policy strength_update on public.friend_strength for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Par exercice en commun : 1 je suis devant, -1 l'autre est devant, 0 égalité (moins de 1 % d'écart).
create or replace function public.compare_strength(who uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, case when abs(a - b) <= 0.01 * greatest(abs(a), abs(b)) then 0 else sign(a - b)::int end), '{}'::jsonb)
  from (
    select m.key as k, (m.value #>> '{}')::numeric as a, (t.data ->> m.key)::numeric as b
    from public.friend_strength me, jsonb_each(me.data) m, public.friend_strength t
    where me.user_id = auth.uid() and t.user_id = who and public.is_friend(who)
      and jsonb_typeof(m.value) = 'number' and jsonb_typeof(t.data -> m.key) = 'number'
  ) x;
$$;
revoke all on function public.compare_strength(uuid) from public, anon, authenticated;
grant execute on function public.compare_strength(uuid) to authenticated;
