-- Initial schema for the fantasy-market ADP tracker.
-- All application access is server-side through a Supabase secret/service-role key.

create extension if not exists pgcrypto;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  sleeper_id text not null unique,
  first_name text not null check (btrim(first_name) <> ''),
  last_name text not null check (btrim(last_name) <> ''),
  full_name text not null check (btrim(full_name) <> ''),
  position text not null check (position in ('QB', 'RB', 'WR', 'TE')),
  team text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.players is
  'Canonical NFL players. sleeper_id is the first provider identifier and can be supplemented later.';

create table if not exists public.adp_sources (
  id smallint generated always as identity primary key,
  slug text not null unique,
  provider text not null check (btrim(provider) <> ''),
  name text not null check (btrim(name) <> ''),
  scoring_format text not null check (scoring_format in ('half_ppr', 'ppr', 'standard')),
  created_at timestamptz not null default now(),
  unique (provider, scoring_format)
);

comment on table public.adp_sources is
  'Provider and scoring-format combinations that produce ADP observations.';

create table if not exists public.adp_snapshots (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  source_id smallint not null references public.adp_sources(id) on delete restrict,
  season smallint not null check (season between 2000 and 2100),
  adp numeric(6, 2) not null check (adp > 0 and adp < 999),
  snapshot_at timestamptz not null,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (player_id, source_id, season, snapshot_at)
);

comment on table public.adp_snapshots is
  'Append-only ADP observations. One import shares a snapshot_at value across all players.';

create index if not exists adp_snapshots_latest_source_season_idx
  on public.adp_snapshots (source_id, season, snapshot_at desc);

create index if not exists adp_snapshots_player_history_idx
  on public.adp_snapshots (player_id, source_id, snapshot_at desc);

create or replace function public.set_players_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists players_set_updated_at on public.players;
create trigger players_set_updated_at
before update on public.players
for each row
execute function public.set_players_updated_at();

insert into public.adp_sources (slug, provider, name, scoring_format)
values ('sleeper-half-ppr', 'sleeper', 'Sleeper Half-PPR', 'half_ppr')
on conflict (slug) do update
set provider = excluded.provider,
    name = excluded.name,
    scoring_format = excluded.scoring_format;

-- Browser roles receive no direct access in this first server-rendered slice.
alter table public.players enable row level security;
alter table public.adp_sources enable row level security;
alter table public.adp_snapshots enable row level security;

revoke all on table public.players from anon, authenticated;
revoke all on table public.adp_sources from anon, authenticated;
revoke all on table public.adp_snapshots from anon, authenticated;

-- Keep server-side service-role access explicit, including identity sequences.
grant usage on schema public to service_role;
grant all on table public.players to service_role;
grant all on table public.adp_sources to service_role;
grant all on table public.adp_snapshots to service_role;
grant usage, select on all sequences in schema public to service_role;
