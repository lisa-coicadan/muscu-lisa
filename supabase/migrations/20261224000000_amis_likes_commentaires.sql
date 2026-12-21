-- « J'aime » sur un commentaire. Base d'essai (muscu-dev) d'abord ; muscu-prod seulement avec l'accord de Lisa.
-- Même règle que les cœurs des séances : visible et possible seulement sur un commentaire que je peux lire
-- (la lecture de « comments » est déjà limitée par ses propres règles). Le commentaire effacé emporte ses cœurs.
create table public.comment_likes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from anon, authenticated;
grant select, insert, delete on public.comment_likes to authenticated;

create policy comment_likes_read on public.comment_likes for select to authenticated
  using (exists (select 1 from public.comments c where c.id = comment_id));
create policy comment_likes_add on public.comment_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.comments c where c.id = comment_id));
create policy comment_likes_remove on public.comment_likes for delete to authenticated using (user_id = (select auth.uid()));
