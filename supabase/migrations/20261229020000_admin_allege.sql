-- Espace admin allégé : par personne, seulement le compte, la version, la dernière ouverture, le nombre et les dates
-- des séances, et l'état de la sauvegarde. Le reste (onglets, écrans, fonctions, exercices, séances menées au bout)
-- n'existe plus qu'en totaux, sans pseudo, e-mail ni identifiant (admin_usage_stats).
-- Le RPE, les programmes, les réglages, la durée et le nombre de séries d'une personne ne sortent plus de la base.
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
    select s.user_id, case when s.session_date ~ '^\d{4}-\d{2}-\d{2}$' then s.session_date::date end as d
    from public.sessions s
    where s.deleted_at is null
  ),
  cardio as (
    select c.user_id, case when c.session_date ~ '^\d{4}-\d{2}-\d{2}$' then c.session_date::date end as d
    from public.cardio_sessions c
    where c.deleted_at is null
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
    -- Dates des séances des 120 derniers jours, rien d'autre : de quoi calculer le rythme.
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', l.d) order by l.d)
        from live l where l.user_id = u.id and l.d >= current_date - 120), '[]'::jsonb),
    'cardio_days', coalesce((select jsonb_agg(c.d order by c.d) from cardio c where c.user_id = u.id and c.d >= current_date - 120), '[]'::jsonb)
  ) order by u.created_at), '[]'::jsonb)
  into result
  from auth.users u
  left join public.profiles p on p.user_id = u.id;

  return jsonb_build_object('generated_at', now(), 'today', current_date, 'people', result);
end;
$$;
revoke all on function public.admin_people() from public, anon, authenticated;
grant execute on function public.admin_people() to authenticated;

-- Totaux sur 30 jours, tout le monde confondu : jamais de pseudo, d'e-mail ni d'identifiant.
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
    select s.user_id, case when s.session_date ~ '^\d{4}-\d{2}-\d{2}$' then s.session_date::date end as d, s.data
    from public.sessions s
    where s.deleted_at is null
  ),
  sets_done as (
    select l.user_id, btrim(regexp_replace(e->>'exerciseName', '\s+', ' ', 'g')) as exercise
    from live l,
         jsonb_array_elements(case when jsonb_typeof(l.data->'sets') = 'array' then l.data->'sets' else '[]'::jsonb end) e
    where l.d >= current_date - 30
      and coalesce((e->>'completed')::boolean, false) and btrim(coalesce(e->>'exerciseName', '')) <> ''
  ),
  exercises as (
    select min(exercise) as name, count(*) as sets, count(distinct user_id) as people
    from sets_done group by lower(exercise) order by 2 desc, 1 limit 15
  ),
  ev as (
    select e.* from public.app_events e where e.created_at > now() - interval '30 days'
  ),
  starts as (
    select not exists (select 1 from ev v where v.user_id = s.user_id and v.name in ('session_saved', 'session_abandon', 'session_draft')
                       and v.created_at >= s.created_at and v.created_at <= s.created_at + interval '6 hours') as unfinished
    from ev s where s.name = 'session_start'
  ),
  tabs as (
    select detail as name, count(*) as views, count(distinct user_id) as people
    from ev where name = 'tab_view' and detail is not null group by 1 order by 2 desc
  ),
  screens as (
    select detail as name, count(*) as views, count(distinct user_id) as people
    from ev where name = 'screen_view' and detail is not null group by 1 order by 2 desc
  ),
  features as (
    select name, detail, count(*) as count, count(distinct user_id) as people
    from ev
    where name not in ('app_open', 'app_resume', 'session_start', 'session_saved', 'session_abandon', 'session_draft', 'session_resume', 'tab_view', 'screen_view')
    group by 1, 2 order by 4 desc, 3 desc limit 40
  )
  select jsonb_build_object(
    'generated_at', now(),
    'accounts', (select count(*) from public.profiles),
    'sessions_total', (select count(*) from live),
    'cardio_total', (select count(*) from public.cardio_sessions where deleted_at is null),
    'tabs_30d', coalesce((select jsonb_agg(to_jsonb(t)) from tabs t), '[]'::jsonb),
    'screens_30d', coalesce((select jsonb_agg(to_jsonb(s)) from screens s), '[]'::jsonb),
    'features_30d', coalesce((select jsonb_agg(to_jsonb(f)) from features f), '[]'::jsonb),
    'exercises_30d', coalesce((select jsonb_agg(to_jsonb(x)) from exercises x), '[]'::jsonb),
    'sessions_started_30d', (select count(*) from starts),
    'sessions_saved_30d', (select count(*) from ev where name = 'session_saved'),
    'sessions_abandoned_30d', (select count(*) from ev where name = 'session_abandon'),
    'sessions_unfinished_30d', (select count(*) from starts where unfinished),
    'sessions_drafted_30d', (select count(*) from ev where name = 'session_draft')
  ) into result;

  return result;
end;
$$;
revoke all on function public.admin_usage_stats() from public, anon, authenticated;
grant execute on function public.admin_usage_stats() to authenticated;

-- Habitudes et programmes par personne : plus affichés nulle part, donc plus lisibles.
drop function if exists public.admin_user_habits();
drop function if exists public.admin_user_programs();
