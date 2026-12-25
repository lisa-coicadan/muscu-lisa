-- Annuler ses propres félicitations, et connaître l'écart à gabarit égal.
-- Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa.
grant delete on public.motivations to authenticated;
create policy motivations_undo_bravo on public.motivations for delete to authenticated
  using (from_user = (select auth.uid()) and kind = 'bravo');

-- Écart en %, de 5 en 5 : positif je suis devant, négatif l'autre est devant, 0 égalité (moins de 1 % d'écart).
create or replace function public.compare_strength(who uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, case
    when abs(a - b) <= 0.01 * greatest(abs(a), abs(b)) then 0
    when least(a, b) <= 0 then (sign(a - b) * 100)::int
    else (sign(a - b) * least(500, greatest(5, round((greatest(a, b) / least(a, b) - 1) * 20) * 5)))::int end), '{}'::jsonb)
  from (
    select m.key as k, (m.value #>> '{}')::numeric as a, (t.data ->> m.key)::numeric as b
    from public.friend_strength me, jsonb_each(me.data) m, public.friend_strength t
    where me.user_id = auth.uid() and t.user_id = who and public.is_friend(who)
      and jsonb_typeof(m.value) = 'number' and jsonb_typeof(t.data -> m.key) = 'number'
  ) x;
$$;
