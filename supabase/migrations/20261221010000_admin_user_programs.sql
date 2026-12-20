-- Espace admin : pour chaque personne, combien de programmes différents et combien de séances par programme.
-- Uniquement des noms de programmes et des comptes : jamais le contenu d'une séance.
-- Réservé aux comptes de la table admins.
create or replace function public.admin_user_programs()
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

  select coalesce(jsonb_agg(jsonb_build_object(
    'pseudo', coalesce(nullif(p.pseudo, ''), '(sans pseudo)'),
    -- Mode d'utilisation choisi : « simple » ou « complete » (une donnée absente vaut Complet).
    'mode', coalesce((select a.data->>'experienceMode' from public.app_settings a where a.user_id = p.user_id), 'complete'),
    'programs', coalesce((
      select jsonb_agg(jsonb_build_object('name', g.name, 'sessions', g.n) order by g.n desc)
      from (
        select coalesce(nullif(s.program_name, ''), '(sans programme)') as name, count(*) as n
        from public.sessions s
        where s.user_id = p.user_id and s.deleted_at is null
        group by 1
      ) g
    ), '[]'::jsonb)
  )), '[]'::jsonb)
  into result
  from public.profiles p;

  return result;
end;
$$;
revoke all on function public.admin_user_programs() from public, anon, authenticated;
grant execute on function public.admin_user_programs() to authenticated;
