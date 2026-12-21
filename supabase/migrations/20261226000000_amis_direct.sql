-- Amis en direct : une séance validée ou un commentaire envoyé s'affiche tout de suite chez les autres.
-- Base d'ESSAI (muscu-dev) d'abord ; muscu-prod seulement avec l'accord explicite de Lisa.
-- Principe : la base envoie un signal VIDE (« quelque chose a changé ») sur le canal privé de chaque personne
-- concernée, « amis:<son identifiant> ». Aucun contenu n'y passe : l'app relit ensuite les tables avec les
-- règles d'accès habituelles, inchangées. Personne ne peut écouter le canal d'un autre, ni y écrire.

-- Prévenir l'auteur de la séance et ses amis. Un signal perdu ne doit jamais faire échouer l'action.
create or replace function public.ping_friends(owners uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  for who in
    select unnest(owners)
    union
    select case when f.user_a = any (owners) then f.user_b else f.user_a end
    from public.friendships f where f.accepted and (f.user_a = any (owners) or f.user_b = any (owners))
  loop
    perform realtime.send('{}'::jsonb, 'change', 'amis:' || who::text, true);
  end loop;
exception when others then
  raise warning 'ping_friends: %', sqlerrm;
end $$;

-- Un seul signal par envoi, même quand l'app renvoie d'un coup ses 30 dernières séances.
create or replace function public.posts_added_ping() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from changed) then perform public.ping_friends(array(select distinct user_id from changed)); end if;
  return null;
end $$;
-- Séances renvoyées à l'identique : rien n'a changé, aucun signal.
create or replace function public.posts_edited_ping() returns trigger language plpgsql security definer set search_path = '' as $$
declare owners uuid[];
begin
  owners := array(select distinct n.user_id from after_rows n join before_rows o on o.user_id = n.user_id and o.id = n.id
    where (n.data, n.visible, n.post_date) is distinct from (o.data, o.visible, o.post_date));
  if cardinality(owners) > 0 then perform public.ping_friends(owners); end if;
  return null;
end $$;
-- Commentaires et j'aime d'une séance.
create or replace function public.reactions_ping() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from changed) then perform public.ping_friends(array(select distinct post_user from changed)); end if;
  return null;
end $$;
create or replace function public.comment_likes_ping() returns trigger language plpgsql security definer set search_path = '' as $$
declare owners uuid[];
begin
  owners := array(select distinct c.post_user from changed x join public.comments c on c.id = x.comment_id);
  if cardinality(owners) > 0 then perform public.ping_friends(owners); end if;
  return null;
end $$;

create trigger posts_ping_add after insert on public.posts referencing new table as changed for each statement execute function public.posts_added_ping();
create trigger posts_ping_del after delete on public.posts referencing old table as changed for each statement execute function public.posts_added_ping();
create trigger posts_ping_edit after update on public.posts referencing old table as before_rows new table as after_rows for each statement execute function public.posts_edited_ping();
create trigger comments_ping_add after insert on public.comments referencing new table as changed for each statement execute function public.reactions_ping();
create trigger comments_ping_del after delete on public.comments referencing old table as changed for each statement execute function public.reactions_ping();
create trigger likes_ping_add after insert on public.likes referencing new table as changed for each statement execute function public.reactions_ping();
create trigger likes_ping_del after delete on public.likes referencing old table as changed for each statement execute function public.reactions_ping();
create trigger comment_likes_ping_add after insert on public.comment_likes referencing new table as changed for each statement execute function public.comment_likes_ping();
create trigger comment_likes_ping_del after delete on public.comment_likes referencing old table as changed for each statement execute function public.comment_likes_ping();

revoke all on function public.ping_friends(uuid[])    from public, anon, authenticated;
revoke all on function public.posts_added_ping()      from public, anon, authenticated;
revoke all on function public.posts_edited_ping()     from public, anon, authenticated;
revoke all on function public.reactions_ping()        from public, anon, authenticated;
revoke all on function public.comment_likes_ping()    from public, anon, authenticated;

-- Écouter seulement son propre canal. Pas de règle d'écriture : aucun téléphone ne peut émettre.
create policy amis_direct_listen on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'amis:' || (select auth.uid())::text);
