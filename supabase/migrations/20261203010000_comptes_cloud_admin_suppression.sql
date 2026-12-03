-- Comptes cloud : suppression de son propre compte + liste des inscrits réservée à Lisa.
-- Étape 6 de docs/PLAN-COMPTES-CLOUD.md. À appliquer après 20261203000000 (muscu-dev d'abord, muscu-prod
-- seulement avec l'accord explicite de Lisa).
--
-- Principes :
--  * L'app n'a PAS la clé « secret » : effacer un compte passe par une fonction qui ne peut effacer
--    QUE le compte de la personne connectée (auth.uid()), jamais un autre.
--  * La liste des inscrits n'est lisible que par un compte présent dans `admins`, et ne renvoie
--    jamais le contenu des séances.
--  * Les fonctions ne sont appelables ni par `anon` ni par « public ».

-- Suppression de mon compte : l'effacement de auth.users emporte tout en cascade
-- (profil, séances, cardio, réglages, instantanés, ligne admins éventuelle).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  delete from auth.users where id = uid;
end;
$$;

-- Suis-je administratrice ? (sert à n'afficher l'espace admin qu'à Lisa)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

-- Liste des inscrits : e-mail, pseudo, dates, nombre de séances déclaré (téléphone) et présent dans le cloud.
-- Jamais le contenu des séances.
create or replace function public.admin_list_users()
returns table (
  user_id uuid,
  email text,
  pseudo text,
  created_at timestamptz,
  import_completed_at timestamptz,
  last_sync_at timestamptz,
  declared_session_count integer,
  cloud_session_count bigint,
  consent_version text
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select u.id,
           u.email::text,
           p.pseudo,
           u.created_at,
           p.import_completed_at,
           p.last_sync_at,
           p.declared_session_count,
           (select count(*) from public.sessions s where s.user_id = u.id and s.deleted_at is null)
             + (select count(*) from public.cardio_sessions c where c.user_id = u.id and c.deleted_at is null),
           p.consent_version
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    order by u.created_at desc;
end;
$$;

revoke all on function public.delete_my_account() from public, anon, authenticated;
revoke all on function public.is_admin()          from public, anon, authenticated;
revoke all on function public.admin_list_users()  from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.is_admin()          to authenticated;
grant execute on function public.admin_list_users()  to authenticated;
