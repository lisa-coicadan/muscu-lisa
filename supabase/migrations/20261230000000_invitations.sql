-- Lien d'invitation : la personne qui crée son compte avec le lien devient amie tout de suite, sans demande.
-- Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa.
-- Envoyer son lien vaut accord de celle qui invite ; l'ouvrir et se connecter vaut accord de l'autre.
-- Le code n'est lisible par personne d'autre. Retirer un ami change le lien : l'ancien ne permet pas de revenir.

create table public.invites (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.invites enable row level security;
revoke all on public.invites from public, anon, authenticated;

alter table public.friendships add column via_invite boolean not null default false;

-- Mon code, créé au premier besoin.
create or replace function public.my_invite()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare mine text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.invites (user_id, code) values (auth.uid(), left(replace(gen_random_uuid()::text, '-', ''), 20))
    on conflict (user_id) do nothing;
  select i.code into mine from public.invites i where i.user_id = auth.uid();
  return mine;
end $$;

-- Qui m'invite ? Lisible avant d'avoir un compte, seulement avec le code : pseudo et icône, rien d'autre.
create or replace function public.invite_from(invite text)
returns table (pseudo text, icon text, icon_color text)
language sql stable security definer set search_path = '' as $$
  select p.pseudo, s.data ->> 'icon', s.data ->> 'iconColor'
  from public.invites i
  join public.profiles p on p.user_id = i.user_id
  left join public.friend_stats s on s.user_id = i.user_id
  where i.code = invite and p.pseudo <> ''
    -- Connecté : mon propre lien, ou celui d'un ami déjà accepté, n'a rien à proposer.
    and i.user_id is distinct from auth.uid()
    and not exists (select 1 from public.friendships f where f.accepted
      and ((f.user_a = i.user_id and f.user_b = auth.uid()) or (f.user_a = auth.uid() and f.user_b = i.user_id)));
$$;

-- Accepter : rend la personne qui a invité, ou rien si le lien n'existe plus ou si c'est le mien.
create or replace function public.accept_invite(invite text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare host uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select i.user_id into host from public.invites i where i.code = invite;
  if host is null or host = auth.uid() then return null; end if;
  -- Une demande en attente, dans un sens ou dans l'autre, est remplacée par l'amitié.
  delete from public.friendships f where not f.accepted
    and ((f.user_a = host and f.user_b = auth.uid()) or (f.user_a = auth.uid() and f.user_b = host));
  insert into public.friendships (user_a, user_b, accepted, via_invite) values (host, auth.uid(), true, true)
    on conflict do nothing;
  return host;
end $$;

-- Quand je retire un ami, mon lien change.
create or replace function public.invite_renew()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.accepted then delete from public.invites i where i.user_id = auth.uid(); end if;
  return null;
end $$;
create trigger friendships_invite_renew after delete on public.friendships for each row execute function public.invite_renew();

revoke all on function public.my_invite()         from public, anon, authenticated;
revoke all on function public.invite_from(text)   from public, anon, authenticated;
revoke all on function public.accept_invite(text) from public, anon, authenticated;
revoke all on function public.invite_renew()      from public, anon, authenticated;
grant execute on function public.my_invite()         to authenticated;
grant execute on function public.invite_from(text)   to anon, authenticated;
grant execute on function public.accept_invite(text) to authenticated;
