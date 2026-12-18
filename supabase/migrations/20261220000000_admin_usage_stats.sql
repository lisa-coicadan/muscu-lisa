-- Statistiques d'usage pour l'espace admin : uniquement des chiffres regroupés.
-- Jamais d'e-mail, de pseudo, de charge, de note ni de contenu de séance : les personnes
-- sont désignées « P1, P2… » (classées par dernière séance), sans lien avec leur compte.
-- Réservé aux comptes de la table admins (même règle que admin_list_users).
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
    select 'P' || row_number() over (order by last_day desc nulls last, total desc) as label, *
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
    'people', coalesce((select jsonb_agg(jsonb_build_object('label', r.label, 'sessions', r.total,
                'sessions_30d', r.last_30d, 'last_session', r.last_day) order by r.last_day desc nulls last)
                from ranked r), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_usage_stats() from public, anon, authenticated;
grant execute on function public.admin_usage_stats() to authenticated;
