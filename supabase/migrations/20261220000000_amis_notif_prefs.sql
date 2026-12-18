-- Quels types de notifications chaque personne veut recevoir. Pas de ligne = tout est activé.
create table public.notif_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requests boolean not null default true,
  likes boolean not null default true,
  comments boolean not null default true,
  motivation boolean not null default true
);
alter table public.notif_prefs enable row level security;
revoke all on public.notif_prefs from anon, authenticated;
grant select, insert, update on public.notif_prefs to authenticated;
create policy notif_prefs_own on public.notif_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- La fonction d'envoi lit les choix du destinataire.
grant select on public.notif_prefs to service_role;
