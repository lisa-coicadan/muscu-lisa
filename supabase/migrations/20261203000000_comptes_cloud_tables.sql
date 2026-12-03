-- Comptes cloud : tables + règles d'accès (RLS). Étape 3 de docs/PLAN-COMPTES-CLOUD.md.
--
-- Principes (voir le plan, §5 et §6) :
--  * Le cloud est une COPIE du téléphone : jamais la source de vérité.
--  * Chaque personne ne lit et n'écrit que SES lignes (user_id = auth.uid()).
--  * Personne ne peut lire les données d'un autre : les amis viendront dans un chantier séparé.
--  * Les séances ne se suppriment pas « pour de vrai » depuis l'app : on les marque supprimées
--    (colonne deleted_at). Il n'y a donc volontairement AUCUN droit DELETE sur ces tables.
--    L'effacement réel (RGPD) passera par la suppression du compte (cascade), étape 6.
--  * La clé publique de l'app (rôle anon) n'a accès à rien.
--
-- Ce fichier est idempotent pour les tables (IF NOT EXISTS) mais pas pour les politiques :
-- à appliquer une seule fois par projet (muscu-dev puis muscu-prod).

-- ─────────────────────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────────────────────

-- Un profil par compte.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pseudo text not null default '' check (char_length(pseudo) <= 60),
  created_at timestamptz not null default now(),
  app_version text,
  -- Rempli quand l'envoi complet de l'historique est terminé ET vérifié.
  import_completed_at timestamptz,
  -- Nombre de séances que l'app dit avoir sur le téléphone (sert à comparer avec le cloud).
  declared_session_count integer check (declared_session_count is null or declared_session_count >= 0),
  last_sync_at timestamptz,
  -- Consentement explicite, séparé (RGPD) : date à laquelle la personne l'a donné
  -- ET version du texte qu'elle a accepté (ex. « 2026-12-v1 »), pour pouvoir prouver
  -- quel texte exact elle a lu et redemander un accord quand le texte change.
  consent_at timestamptz,
  consent_version text check (consent_version is null or char_length(consent_version) <= 40),
  -- Le consentement est complet ou absent : pas de date sans version, ni l'inverse.
  constraint profiles_consent_complete check ((consent_at is null) = (consent_version is null))
);

-- Une ligne par séance de muscu. La clé est (compte, id de la séance) : les ids de l'app
-- (s + horodatage) ne sont pas uniques entre personnes.
create table if not exists public.sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  session_date text,        -- date de la séance, telle que l'app la stocke (pour chercher/comparer plus tard)
  type_name text,           -- nom du type de séance
  program_name text,        -- nom du programme
  data jsonb not null,      -- la séance complète, copie fidèle du format de l'app
  fingerprint text,         -- empreinte du contenu, pour ne renvoyer que ce qui a changé
  deleted_at timestamptz,   -- suppression douce : la ligne reste, récupérable
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Idem pour le cardio.
create table if not exists public.cardio_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  session_date text,
  type_name text,
  data jsonb not null,
  fingerprint text,
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Tout le reste d'AppData (programmes, exercices, objectifs, pesées, 1RM…) en un seul bloc.
create table if not exists public.app_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Instantanés complets (les 5 derniers par personne, voir le déclencheur plus bas).
create table if not exists public.backups (
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  data jsonb not null,
  primary key (user_id, created_at)
);

-- Comptes administrateurs (Lisa seule). Personne ne peut la lire ni l'écrire depuis l'app :
-- elle sera consultée uniquement par des fonctions réservées (étape 6).
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Règles d'accès (RLS)
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.profiles        enable row level security;
alter table public.sessions        enable row level security;
alter table public.cardio_sessions enable row level security;
alter table public.app_settings    enable row level security;
alter table public.backups         enable row level security;
alter table public.admins          enable row level security;

-- Pas de droit par défaut pour personne, puis on donne le strict nécessaire aux comptes connectés.
revoke all on public.profiles, public.sessions, public.cardio_sessions,
              public.app_settings, public.backups, public.admins
  from anon, authenticated;

grant select, insert, update on public.profiles        to authenticated;
grant select, insert, update on public.sessions        to authenticated;
grant select, insert, update on public.cardio_sessions to authenticated;
grant select, insert, update on public.app_settings    to authenticated;
grant select, insert         on public.backups         to authenticated;
-- admins : aucun droit pour authenticated (table fermée à l'app).

-- profiles
create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- sessions
create policy sessions_select_own on public.sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy sessions_insert_own on public.sessions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy sessions_update_own on public.sessions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- cardio_sessions
create policy cardio_select_own on public.cardio_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy cardio_insert_own on public.cardio_sessions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy cardio_update_own on public.cardio_sessions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- app_settings
create policy settings_select_own on public.app_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy settings_insert_own on public.app_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy settings_update_own on public.app_settings
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- backups (lecture + ajout seulement : un instantané ne se modifie pas)
create policy backups_select_own on public.backups
  for select to authenticated using (user_id = (select auth.uid()));
create policy backups_insert_own on public.backups
  for insert to authenticated with check (user_id = (select auth.uid()));

-- admins : RLS activée et AUCUNE politique → fermée à tout le monde côté app.

-- ─────────────────────────────────────────────────────────────────────────────
-- Instantanés : on ne garde que les 5 derniers par personne
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.prune_backups()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.backups b
  where b.user_id = new.user_id
    and b.created_at not in (
      select created_at from public.backups
      where user_id = new.user_id
      order by created_at desc
      limit 5
    );
  return null;
end;
$$;

-- La fonction ne doit pas être appelable à la main depuis l'app.
revoke all on function public.prune_backups() from public, anon, authenticated;

drop trigger if exists backups_prune on public.backups;
create trigger backups_prune
  after insert on public.backups
  for each row execute function public.prune_backups();
