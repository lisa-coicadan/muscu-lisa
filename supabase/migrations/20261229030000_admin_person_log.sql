-- Espace admin : journal d'une personne, action par action, sur 90 jours au plus (choix de Lisa du 29/12/2026).
-- Seulement ce que l'app note déjà dans app_events : une heure, un nom court, un détail court, la version.
-- Jamais de valeur ni de contenu : ni charge, ni poids, ni RPE, ni note, ni nom d'exercice.
-- Réservé aux comptes de la table admins.
create or replace function public.admin_person_log(person uuid)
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

  -- Les actions envoyées ensemble ont la même heure : « id » garde l'ordre.
  -- Pas de coupure ici : app_events_limit_trg limite déjà à 500 actions par compte et par jour.
  select coalesce(jsonb_agg(jsonb_build_object('at', e.created_at, 'name', e.name, 'detail', e.detail, 'version', e.app_version)
                            order by e.created_at, e.id), '[]'::jsonb)
  into result
  from public.app_events e
  where e.user_id = person and e.created_at > now() - interval '90 days';

  return jsonb_build_object('generated_at', now(), 'events', result);
end;
$$;
revoke all on function public.admin_person_log(uuid) from public, anon, authenticated;
grant execute on function public.admin_person_log(uuid) to authenticated;
