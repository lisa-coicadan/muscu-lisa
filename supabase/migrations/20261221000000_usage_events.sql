-- Journal d'usage par personne (espace admin) : quels écrans, quelles fonctions, à quelle heure,
-- quelle version. Même règle que le texte « Données personnelles » : « des logs d'utilisation »,
-- jamais de contenu de séance (ni charges, ni notes, ni ressenti, ni noms d'exercices).
-- Un événement = un nom court (ex. app_open, tab_view, session_start) + un détail court (ex. le nom de l'onglet).

create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null check (name ~ '^[a-z_]{1,40}$'),
  detail text check (detail is null or char_length(detail) <= 60),
  app_version text check (app_version is null or char_length(app_version) <= 40)
);
create index if not exists app_events_user_idx on public.app_events (user_id, created_at desc);
create index if not exists app_events_created_idx on public.app_events (created_at desc);

alter table public.app_events enable row level security;
revoke all on public.app_events from public, anon, authenticated;
grant insert on public.app_events to authenticated;

-- On ne peut écrire qu'au nom de son propre compte ; personne ne peut relire (sauf les fonctions admin).
drop policy if exists app_events_insert_own on public.app_events;
create policy app_events_insert_own on public.app_events
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Garde-fous : au plus 500 événements par compte et par jour ; au-delà de 90 jours, effacés au passage.
create or replace function public.app_events_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.app_events where user_id = new.user_id and created_at > now() - interval '1 day') >= 500 then
    raise exception 'too many events' using errcode = '54000';
  end if;
  delete from public.app_events where created_at < now() - interval '90 days';
  return new;
end;
$$;
revoke all on function public.app_events_limit() from public, anon, authenticated;
drop trigger if exists app_events_limit_trg on public.app_events;
create trigger app_events_limit_trg before insert on public.app_events
  for each row execute function public.app_events_limit();

-- Liste des inscrits : ajoute la version de l'appli et la dernière ouverture.
drop function if exists public.admin_list_users();
create function public.admin_list_users()
returns table (
  user_id uuid,
  email text,
  pseudo text,
  created_at timestamptz,
  import_completed_at timestamptz,
  last_sync_at timestamptz,
  declared_session_count integer,
  cloud_session_count bigint,
  consent_version text,
  app_version text,
  last_seen_at timestamptz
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
           p.consent_version,
           p.app_version,
           (select max(e.created_at) from public.app_events e where e.user_id = u.id)
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    order by u.created_at desc;
end;
$$;
revoke all on function public.admin_list_users() from public, anon, authenticated;
grant execute on function public.admin_list_users() to authenticated;

-- Habitudes par personne sur 30 jours : ouvertures, jours et heures habituels (heure de Paris),
-- fonctions utilisées, séances commencées / enregistrées / abandonnées (commencée, rien enregistré dans les 6 h).
create or replace function public.admin_user_habits()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with ev as (
    select e.*, e.created_at at time zone 'Europe/Paris' as local_ts
    from public.app_events e
    where e.created_at > now() - interval '30 days'
  ),
  starts as (
    select s.user_id, s.id,
           not exists (select 1 from ev v where v.user_id = s.user_id and v.name = 'session_saved'
                       and v.created_at >= s.created_at and v.created_at <= s.created_at + interval '6 hours') as abandoned
    from ev s where s.name = 'session_start'
  ),
  people as (
    select p.user_id, coalesce(nullif(p.pseudo, ''), '(sans pseudo)') as pseudo, p.app_version, p.created_at
    from public.profiles p
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'pseudo', pe.pseudo,
    'app_version', pe.app_version,
    'account_age_days', (current_date - pe.created_at::date),
    'last_seen', (select max(created_at) from public.app_events x where x.user_id = pe.user_id),
    'opens_30d', (select count(*) from ev where ev.user_id = pe.user_id and ev.name = 'app_open'),
    'active_days_30d', (select count(distinct local_ts::date) from ev where ev.user_id = pe.user_id),
    'weekdays', (select coalesce(jsonb_object_agg(d, n), '{}'::jsonb) from (
        select extract(isodow from local_ts)::int as d, count(*) as n from ev
        where ev.user_id = pe.user_id and ev.name = 'app_open' group by 1) w),
    'hours', (select coalesce(jsonb_object_agg(h, n), '{}'::jsonb) from (
        select extract(hour from local_ts)::int as h, count(*) as n from ev
        where ev.user_id = pe.user_id and ev.name = 'app_open' group by 1) w),
    'features', (select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'detail', f.detail, 'count', f.n) order by f.n desc), '[]'::jsonb) from (
        select name, detail, count(*) as n from ev
        where ev.user_id = pe.user_id and ev.name not in ('app_open', 'session_start', 'session_saved')
        group by 1, 2 order by n desc limit 12) f),
    'sessions_started', (select count(*) from starts where starts.user_id = pe.user_id),
    'sessions_saved', (select count(*) from ev where ev.user_id = pe.user_id and ev.name = 'session_saved'),
    'sessions_abandoned', (select count(*) from starts where starts.user_id = pe.user_id and starts.abandoned)
  ) order by (select max(created_at) from public.app_events x where x.user_id = pe.user_id) desc nulls last), '[]'::jsonb)
  into result
  from people pe;

  return jsonb_build_object('generated_at', now(), 'people', result);
end;
$$;
revoke all on function public.admin_user_habits() from public, anon, authenticated;
grant execute on function public.admin_user_habits() to authenticated;
