-- Journal des erreurs de l'app + statistiques d'usage avec pseudo (espace admin).
-- Le texte « Données personnelles » dit : Lisa voit pseudo, e-mail et des logs d'utilisation,
-- jamais les notes, le ressenti ni les pesées. Une erreur ne contient donc que : message technique,
-- écran, version, navigateur. Jamais de contenu de séance.

create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  screen text check (screen is null or char_length(screen) <= 100),
  message text not null check (char_length(message) between 1 and 500),
  stack text check (stack is null or char_length(stack) <= 2000),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300)
);
create index if not exists app_errors_created_idx on public.app_errors (created_at desc);

alter table public.app_errors enable row level security;
revoke all on public.app_errors from public, anon, authenticated;
grant insert on public.app_errors to authenticated;

-- On ne peut écrire qu'au nom de son propre compte ; personne ne peut relire (sauf les fonctions admin).
drop policy if exists app_errors_insert_own on public.app_errors;
create policy app_errors_insert_own on public.app_errors
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Garde-fou : au plus 50 erreurs par compte et par jour (une boucle d'erreurs ne doit pas remplir la base),
-- et les erreurs de plus de 90 jours sont effacées au passage.
create or replace function public.app_errors_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.app_errors where user_id = new.user_id and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too many errors' using errcode = '54000';
  end if;
  delete from public.app_errors where created_at < now() - interval '90 days';
  return new;
end;
$$;
revoke all on function public.app_errors_limit() from public, anon, authenticated;
drop trigger if exists app_errors_limit_trg on public.app_errors;
create trigger app_errors_limit_trg before insert on public.app_errors
  for each row execute function public.app_errors_limit();

-- Lecture réservée aux administrateurs : erreurs regroupées + les 30 dernières avec le pseudo.
create or replace function public.admin_error_log()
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

  with e as (
    select a.*, coalesce(nullif(p.pseudo, ''), '(sans pseudo)') as pseudo
    from public.app_errors a left join public.profiles p on p.user_id = a.user_id
    where a.created_at > now() - interval '30 days'
  ),
  groups as (
    select message, count(*) as times,
           array_agg(distinct pseudo order by pseudo) as people,
           max(created_at) as last_seen,
           array_agg(distinct app_version) filter (where app_version is not null) as versions
    from e group by message order by max(created_at) desc limit 20
  ),
  recent as (
    select created_at, pseudo, app_version, screen, message, left(coalesce(user_agent, ''), 120) as user_agent
    from e order by created_at desc limit 30
  )
  select jsonb_build_object(
    'generated_at', now(),
    'total_30d', (select count(*) from e),
    'groups', coalesce((select jsonb_agg(to_jsonb(g)) from groups g), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from recent r), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_error_log() from public, anon, authenticated;
grant execute on function public.admin_error_log() to authenticated;

-- Statistiques d'usage : maintenant avec le pseudo de chaque personne (remplace la version « P1, P2 »).
create or replace function public.admin_usage_stats()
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

  with live as (
    select s.user_id,
           case when s.session_date ~ '^\d{4}-\d{2}-\d{2}$' then s.session_date::date end as d,
           s.type_name, s.program_name, s.data
    from public.sessions s
    where s.deleted_at is null
  ),
  per_person as (
    select user_id,
           count(*) as total,
           count(*) filter (where d >= current_date - 30) as last_30d,
           max(d) as last_day
    from live group by user_id
  ),
  ranked as (
    select (select p.pseudo from public.profiles p where p.user_id = per_person.user_id) as pseudo, *
    from per_person
  ),
  weeks as (
    select date_trunc('week', d)::date as week, count(*) as sessions, count(distinct user_id) as people
    from live
    where d >= current_date - 84
    group by 1 order by 1
  ),
  programs as (
    select coalesce(nullif(program_name, ''), '(sans programme)') as name, count(*) as sessions
    from live group by 1 order by 2 desc limit 10
  ),
  types as (
    select coalesce(nullif(type_name, ''), '(sans nom)') as name, count(*) as sessions
    from live group by 1 order by 2 desc limit 10
  ),
  sets_done as (
    select l.user_id, e->>'exerciseName' as exercise
    from live l,
         jsonb_array_elements(case when jsonb_typeof(l.data->'sets') = 'array' then l.data->'sets' else '[]'::jsonb end) e
    where coalesce((e->>'completed')::boolean, false) and coalesce(e->>'exerciseName', '') <> ''
  ),
  exercises as (
    select exercise as name, count(*) as sets, count(distinct user_id) as people
    from sets_done group by 1 order by 2 desc limit 15
  ),
  sizes as (
    select avg(case when jsonb_typeof(data->'sets') = 'array' then jsonb_array_length(data->'sets') end) as avg_sets,
           avg(case when (data->>'duration') ~ '^\d+(\.\d+)?$' then (data->>'duration')::numeric end) as avg_minutes
    from live
  ),
  modes as (
    select coalesce(a.data->>'experienceMode', 'complete') as mode, count(*) as people
    from public.app_settings a group by 1
  ),
  versions as (
    select coalesce(app_version, '(inconnue)') as version, count(*) as people
    from public.profiles group by 1 order by 2 desc
  )
  select jsonb_build_object(
    'generated_at', now(),
    'accounts', (select count(*) from public.profiles),
    'with_sessions', (select count(*) from per_person),
    'active_7d', (select count(*) from per_person where last_day >= current_date - 7),
    'active_30d', (select count(*) from per_person where last_day >= current_date - 30),
    'sessions_total', (select count(*) from live),
    'cardio_total', (select count(*) from public.cardio_sessions where deleted_at is null),
    'avg_sets_per_session', (select round(avg_sets, 1) from sizes),
    'avg_minutes_per_session', (select round(avg_minutes, 0) from sizes),
    'per_week', coalesce((select jsonb_agg(to_jsonb(w)) from weeks w), '[]'::jsonb),
    'programs', coalesce((select jsonb_agg(to_jsonb(p)) from programs p), '[]'::jsonb),
    'types', coalesce((select jsonb_agg(to_jsonb(t)) from types t), '[]'::jsonb),
    'top_exercises', coalesce((select jsonb_agg(to_jsonb(x)) from exercises x), '[]'::jsonb),
    'modes', coalesce((select jsonb_agg(to_jsonb(m)) from modes m), '[]'::jsonb),
    'versions', coalesce((select jsonb_agg(to_jsonb(v)) from versions v), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('pseudo', coalesce(nullif(r.pseudo, ''), '(sans pseudo)'), 'sessions', r.total,
                'sessions_30d', r.last_30d, 'last_session', r.last_day) order by r.last_day desc nulls last)
                from ranked r), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_usage_stats() from public, anon, authenticated;
grant execute on function public.admin_usage_stats() to authenticated;
