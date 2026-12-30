-- « Qui est le plus fort ? » : la tranche de poids de l'ami (de 10 en 10), pour convertir mes tractions, dips et pompes à son gabarit.
-- Accord de Lisa (30/12/2026) : jamais affichée, mais on peut la déduire des calculs. Le poids exact n'est pas dans la table.
-- Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa. À appliquer AVANT d'envoyer l'app.
create or replace function public.compare_strength(who uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, case
    when k = '_poids' then sign(floor(a / 10) - floor(b / 10))::int
    when abs(a - b) <= 0.01 * greatest(abs(a), abs(b)) then 0
    when least(a, b) <= 0 then (sign(a - b) * 100)::int
    else (sign(a - b) * least(500, greatest(5, round((greatest(a, b) / least(a, b) - 1) * 20) * 5)))::int end), '{}'::jsonb)
    || coalesce((select jsonb_build_object('_tranche', (floor((f.data ->> '_poids')::numeric / 10) * 10)::int)
      from public.friend_strength f where f.user_id = who and public.is_friend(who) and jsonb_typeof(f.data -> '_poids') = 'number'), '{}'::jsonb)
  from (
    select m.key as k, (m.value #>> '{}')::numeric as a, (t.data ->> m.key)::numeric as b
    from public.friend_strength me, jsonb_each(me.data) m, public.friend_strength t
    where me.user_id = auth.uid() and t.user_id = who and public.is_friend(who)
      and jsonb_typeof(m.value) = 'number' and jsonb_typeof(t.data -> m.key) = 'number'
  ) x;
$$;
