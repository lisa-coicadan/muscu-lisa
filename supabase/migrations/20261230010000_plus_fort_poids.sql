-- « Qui est le plus fort ? » : dire qui est le plus lourd, sans jamais donner le poids ni l'écart.
-- Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa.
-- À appliquer AVANT d'envoyer l'app. Une app plus ancienne ignore « _poids ».
-- « _poids » : 1 je suis plus lourd, -1 l'autre, 0 même tranche de 10 kg.
-- La table ne contient que la tranche : tâtonner avec son propre poids ne donne rien de plus précis.
create or replace function public.compare_strength(who uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, case
    when k = '_poids' then sign(floor(a / 10) - floor(b / 10))::int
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
