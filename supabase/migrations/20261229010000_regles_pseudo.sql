-- Règles des pseudos, validées par Lisa le 29/12/2026. Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec son accord.
-- Mêmes règles que src/lib/pseudo.ts : les changer ensemble.
create or replace function public.pseudo_valid(p text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    p ~ '^[a-z0-9_][a-z0-9._]{1,28}[a-z0-9_]$'   -- a-z, chiffres, « . », « _ » ; 3 à 30 ; pas de point au bord
    and p !~ '\.\.'
    and p ~ '[a-z]'
    -- Mots réservés, même déguisés avec « . » ou « _ ».
    and translate(p, '._', '') not in ('admin', 'support', 'contact', 'officiel', 'muscu')
    and strpos(translate(p, '._', ''), 'musculisa') = 0, false);
$$;

-- Remplace la règle « pas d'espace ». Un ancien pseudo reste accepté tant qu'il ne change pas : aucune sauvegarde bloquée.
create or replace function public.pseudo_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.pseudo_valid(new.pseudo) and not exists (
    select 1 from public.profiles x where x.user_id = new.user_id and x.pseudo = new.pseudo) then
    raise exception 'pseudo_rules' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger profiles_pseudo_no_space on public.profiles;
drop function public.pseudo_no_space();
create trigger profiles_pseudo_rules before insert or update of pseudo on public.profiles
  for each row execute function public.pseudo_rules();
revoke all on function public.pseudo_valid(text) from public, anon, authenticated;
revoke all on function public.pseudo_rules()     from public, anon, authenticated;

-- Comptes existants : espace → point, sans majuscule ni accent (« Alice Moreau » → « alice.moreau »).
-- Aucune lettre n'est jamais retirée. Un pseudo qui ne respecterait toujours pas les règles, ou déjà porté par quelqu'un d'autre, n'est pas touché.
do $$
declare r record;
begin
  for r in
    select user_id, lower(regexp_replace(normalize(
      regexp_replace(trim(pseudo), '[[:space:]]+', '.', 'g'), NFD), '[\u0300-\u036f]', '', 'g')) as clean
    from public.profiles where not public.pseudo_valid(pseudo)
  loop
    if public.pseudo_valid(r.clean) then
      begin
        update public.profiles set pseudo = r.clean where user_id = r.user_id;
      exception when unique_violation then null;
      end;
    end if;
  end loop;
end $$;
