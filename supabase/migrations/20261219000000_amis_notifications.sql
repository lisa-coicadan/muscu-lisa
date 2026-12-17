-- Notifications sur le téléphone : abonnements des appareils, cloches par ami, et journal anti-doublon.
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null
);
create table public.bells (
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  primary key (user_id, friend_id)
);
-- Écrit et lu par la fonction d'envoi seulement.
create table public.push_log (key text primary key, sent_at timestamptz not null default now());

alter table public.push_subscriptions enable row level security;
alter table public.bells enable row level security;
alter table public.push_log enable row level security;
revoke all on public.push_subscriptions, public.bells, public.push_log from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select, insert, delete on public.bells to authenticated;
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy bells_own on public.bells for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.is_friend(friend_id));

-- Un appareil change de compte : son abonnement suit la personne connectée.
create function public.save_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
  language sql security definer set search_path = '' as $$
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  select p_endpoint, auth.uid(), p_p256dh, p_auth where auth.uid() is not null
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
$$;
revoke all on function public.save_subscription(text, text, text) from public, anon;
grant execute on function public.save_subscription(text, text, text) to authenticated;

grant select, delete on public.push_subscriptions to service_role;
grant select, insert on public.push_log to service_role;
grant select on public.bells, public.friendships, public.likes, public.comments, public.motivations, public.posts, public.friend_stats to service_role;
grant select on public.profiles to service_role;
