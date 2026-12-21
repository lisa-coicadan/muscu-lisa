-- On ne peut pas aimer son propre commentaire (décision de Lisa, 21/12). Base d'essai (muscu-dev) d'abord.
drop policy comment_likes_add on public.comment_likes;
create policy comment_likes_add on public.comment_likes for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.comments c where c.id = comment_id and c.user_id <> (select auth.uid())));
