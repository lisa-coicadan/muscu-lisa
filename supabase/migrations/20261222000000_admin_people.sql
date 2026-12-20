-- Espace admin, nouvelle version : tout ce qu'il faut pour comprendre comment chaque personne utilise l'app,
-- en une seule lecture. Les calculs (statut régulier / décroche…, tendances, croisements) se font dans l'app
-- (src/lib/adminPeople.ts) ; ici on ne fait que rassembler les chiffres bruts, personne par personne.
-- Lisa a accepté de voir les noms d'exercices et de programmes de ses amis (20/12/2026).
-- Réservé aux comptes de la table admins.
create or replace function public.admin_people()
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
           s.program_name, s.data
    from public.sessions s
    where s.deleted_at is null
  ),
  cardio as (
    select c.user_id,
           case when c.session_date ~ '^\d{4}-\d{2}-\d{2}$' then c.session_date::date end as d,
           c.data
    from public.cardio_sessions c
    where c.deleted_at is null
  ),
  sets_done as (
    select l.user_id, e->>'exerciseName' as exercise,
           case when (e->>'rpe') ~ '^\d+(\.\d+)?$' then (e->>'rpe')::numeric end as rpe
    from live l,
         jsonb_array_elements(case when jsonb_typeof(l.data->'sets') = 'array' then l.data->'sets' else '[]'::jsonb end) e
    where l.d >= current_date - 30
      and coalesce((e->>'completed')::boolean, false) and coalesce(e->>'exerciseName', '') <> ''
  ),
  ev as (
    select e.* from public.app_events e where e.created_at > now() - interval '60 days'
  ),
  starts as (
    select s.user_id,
           not exists (select 1 from ev v where v.user_id = s.user_id and v.name = 'session_saved'
                       and v.created_at >= s.created_at and v.created_at <= s.created_at + interval '6 hours') as abandoned
    from ev s where s.name = 'session_start' and s.created_at > now() - interval '30 days'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', u.id,
    'email', u.email,
    'pseudo', coalesce(nullif(p.pseudo, ''), '(sans pseudo)'),
    'created_at', u.created_at,
    'app_version', p.app_version,
    'last_seen_at', (select max(x.created_at) from public.app_events x where x.user_id = u.id),
    'last_sync_at', p.last_sync_at,
    'import_completed_at', p.import_completed_at,
    'declared_session_count', p.declared_session_count,
    'sessions_total', (select count(*) from live where live.user_id = u.id),
    'cardio_total', (select count(*) from cardio where cardio.user_id = u.id),
    -- Réglages tels qu'enregistrés : null = jamais choisi (l'app applique alors la valeur par défaut).
    'mode', a.data->>'experienceMode',
    'rpe_level', a.data->>'rpeLevel',
    'force_exercises', case when jsonb_typeof(a.data->'forceExercises') = 'array' then a.data->'forceExercises' end,
    -- Séances des 120 derniers jours (date, durée, séries faites) : de quoi calculer rythme et tendances.
    'days', coalesce((select jsonb_agg(jsonb_build_object(
          'd', l.d,
          'min', case when (l.data->>'duration') ~ '^\d+(\.\d+)?$' then round((l.data->>'duration')::numeric) end,
          'sets', (select count(*) from jsonb_array_elements(case when jsonb_typeof(l.data->'sets') = 'array' then l.data->'sets' else '[]'::jsonb end) e
                   where coalesce((e->>'completed')::boolean, false))
        ) order by l.d)
        from live l where l.user_id = u.id and l.d >= current_date - 120), '[]'::jsonb),
    'cardio_days', coalesce((select jsonb_agg(c.d order by c.d) from cardio c where c.user_id = u.id and c.d >= current_date - 120), '[]'::jsonb),
    'programs', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'total', g.total, 'last30', g.last30) order by g.total desc) from (
        select coalesce(nullif(l.program_name, ''), '(sans programme)') as name, count(*) as total,
               count(*) filter (where l.d >= current_date - 30) as last30
        from live l where l.user_id = u.id group by 1) g), '[]'::jsonb),
    'exercises_30d', coalesce((select jsonb_agg(jsonb_build_object('name', x.exercise, 'sets', x.n, 'rpe', x.rpe) order by x.n desc) from (
        select exercise, count(*) as n, round(avg(rpe), 1) as rpe
        from sets_done where sets_done.user_id = u.id group by 1 order by 2 desc limit 15) x), '[]'::jsonb),
    'opens_30d', (select count(*) from ev where ev.user_id = u.id and ev.name = 'app_open' and ev.created_at > now() - interval '30 days'),
    'opens_prev_30d', (select count(*) from ev where ev.user_id = u.id and ev.name = 'app_open' and ev.created_at <= now() - interval '30 days'),
    'active_days_30d', (select count(distinct (ev.created_at at time zone 'Europe/Paris')::date) from ev
                        where ev.user_id = u.id and ev.created_at > now() - interval '30 days'),
    'tabs_30d', (select coalesce(jsonb_object_agg(t.detail, t.n), '{}'::jsonb) from (
        select detail, count(*) as n from ev
        where ev.user_id = u.id and ev.name = 'tab_view' and ev.detail is not null and ev.created_at > now() - interval '30 days'
        group by 1) t),
    'features_30d', (select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'detail', f.detail, 'count', f.n) order by f.n desc), '[]'::jsonb) from (
        select name, detail, count(*) as n from ev
        where ev.user_id = u.id and ev.created_at > now() - interval '30 days'
          and ev.name not in ('app_open', 'session_start', 'session_saved', 'tab_view')
        group by 1, 2 order by n desc limit 20) f),
    'sessions_started_30d', (select count(*) from starts where starts.user_id = u.id),
    'sessions_saved_30d', (select count(*) from ev where ev.user_id = u.id and ev.name = 'session_saved' and ev.created_at > now() - interval '30 days'),
    'sessions_abandoned_30d', (select count(*) from starts where starts.user_id = u.id and starts.abandoned)
  ) order by u.created_at), '[]'::jsonb)
  into result
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  left join public.app_settings a on a.user_id = u.id;

  return jsonb_build_object('generated_at', now(), 'today', current_date, 'people', result);
end;
$$;
revoke all on function public.admin_people() from public, anon, authenticated;
grant execute on function public.admin_people() to authenticated;
