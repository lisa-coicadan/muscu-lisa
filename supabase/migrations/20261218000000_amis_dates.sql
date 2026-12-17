-- Date de chaque « j'aime », pour les notifications. Base d'essai (muscu-dev) d'abord.
alter table public.likes add column created_at timestamptz not null default now();
