-- Historical and in-season nflverse player statistics.
-- This is an additive migration; the deployed ADP application remains compatible.

create table if not exists public.stats_import_runs (
  id bigint generated always as identity primary key,
  season smallint not null check (season between 2000 and 2100),
  status text not null check (status in ('running', 'completed', 'failed')),
  source_updated_at timestamptz,
  source_urls jsonb not null default '{}'::jsonb,
  game_rows integer not null default 0 check (game_rows >= 0),
  season_rows integer not null default 0 check (season_rows >= 0),
  unresolved_players integer not null default 0 check (unresolved_players >= 0),
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.player_game_stats (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  import_run_id bigint references public.stats_import_runs (id) on delete set null,
  season smallint not null check (season between 2000 and 2100),
  season_type text not null default 'REG' check (season_type in ('REG', 'POST')),
  week smallint not null check (week between 1 and 25),
  game_id text not null check (btrim(game_id) <> ''),
  team text not null check (btrim(team) <> ''),
  opponent text not null check (btrim(opponent) <> ''),
  offense_snaps integer check (offense_snaps >= 0),
  offense_snap_pct numeric(8, 6) check (offense_snap_pct between 0 and 1),
  team_carries integer check (team_carries >= 0),
  carry_share numeric(8, 6) check (carry_share between 0 and 1),
  carries integer not null check (carries >= 0),
  rushing_yards integer not null,
  yards_per_carry numeric(8, 3),
  rushing_tds integer not null check (rushing_tds >= 0),
  receptions integer not null check (receptions >= 0),
  targets integer not null check (targets >= 0),
  receiving_yards integer not null,
  receiving_tds integer not null check (receiving_tds >= 0),
  red_zone_carries integer not null check (red_zone_carries >= 0),
  red_zone_targets integer not null check (red_zone_targets >= 0),
  completions integer not null check (completions >= 0),
  attempts integer not null check (attempts >= 0),
  passing_yards integer not null,
  passing_tds integer not null check (passing_tds >= 0),
  fantasy_points_ppr numeric(9, 3) not null,
  position_week_rank integer not null check (position_week_rank > 0),
  routes_run integer check (routes_run >= 0),
  yards_per_route_run numeric(8, 3),
  source_updated_at timestamptz,
  imported_at timestamptz not null default now(),
  unique (player_id, season, season_type, game_id)
);

create table if not exists public.player_season_stats (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  import_run_id bigint references public.stats_import_runs (id) on delete set null,
  season smallint not null check (season between 2000 and 2100),
  season_type text not null default 'REG' check (season_type in ('REG', 'POST')),
  recent_team text not null check (btrim(recent_team) <> ''),
  games integer not null check (games > 0),
  offense_snaps integer check (offense_snaps >= 0),
  offense_snap_pct numeric(8, 6) check (offense_snap_pct between 0 and 1),
  carries integer not null check (carries >= 0),
  carry_share numeric(8, 6) check (carry_share between 0 and 1),
  rushing_yards integer not null,
  yards_per_carry numeric(8, 3),
  rushing_tds integer not null check (rushing_tds >= 0),
  receptions integer not null check (receptions >= 0),
  targets integer not null check (targets >= 0),
  receiving_yards integer not null,
  receiving_tds integer not null check (receiving_tds >= 0),
  red_zone_carries integer not null check (red_zone_carries >= 0),
  red_zone_targets integer not null check (red_zone_targets >= 0),
  completions integer not null check (completions >= 0),
  attempts integer not null check (attempts >= 0),
  passing_yards integer not null,
  passing_tds integer not null check (passing_tds >= 0),
  total_tds integer not null check (total_tds >= 0),
  fantasy_points_ppr numeric(9, 3) not null,
  fantasy_points_ppr_per_game numeric(9, 3) not null,
  position_season_rank integer not null check (position_season_rank > 0),
  routes_run integer check (routes_run >= 0),
  yards_per_route_run numeric(8, 3),
  source_updated_at timestamptz,
  imported_at timestamptz not null default now(),
  unique (player_id, season, season_type)
);

create index if not exists player_game_stats_player_season_week_idx
  on public.player_game_stats (player_id, season, season_type, week);
create index if not exists player_season_stats_season_ppr_idx
  on public.player_season_stats (season, season_type, fantasy_points_ppr desc);
create index if not exists stats_import_runs_season_completed_idx
  on public.stats_import_runs (season, completed_at desc)
  where status = 'completed';

create or replace function public.replace_nflverse_season_stats(
  p_run_id bigint,
  p_game_stats jsonb,
  p_season_stats jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season smallint;
begin
  if jsonb_typeof(p_game_stats) is distinct from 'array'
     or jsonb_typeof(p_season_stats) is distinct from 'array' then
    raise exception 'Stats payloads must be JSON arrays';
  end if;

  select run.season
  into v_season
  from public.stats_import_runs as run
  where run.id = p_run_id
    and run.status = 'running'
  for update;

  if v_season is null then
    raise exception 'Running stats import % not found', p_run_id;
  end if;

  delete from public.player_game_stats
  where season = v_season and season_type = 'REG';

  insert into public.player_game_stats (
    player_id, import_run_id, season, season_type, week, game_id, team, opponent,
    offense_snaps, offense_snap_pct, team_carries, carry_share, carries,
    rushing_yards, yards_per_carry, rushing_tds, receptions, targets,
    receiving_yards, receiving_tds, red_zone_carries, red_zone_targets,
    completions, attempts, passing_yards, passing_tds, fantasy_points_ppr,
    position_week_rank, routes_run, yards_per_route_run, source_updated_at
  )
  select
    row.player_id, p_run_id, row.season, 'REG', row.week, row.game_id,
    row.team, row.opponent, row.offense_snaps, row.offense_snap_pct,
    row.team_carries, row.carry_share, row.carries, row.rushing_yards,
    row.yards_per_carry, row.rushing_tds, row.receptions, row.targets,
    row.receiving_yards, row.receiving_tds, row.red_zone_carries,
    row.red_zone_targets, row.completions, row.attempts, row.passing_yards,
    row.passing_tds, row.fantasy_points_ppr, row.position_week_rank,
    row.routes_run, row.yards_per_route_run, row.source_updated_at
  from jsonb_to_recordset(p_game_stats) as row (
    player_id uuid, season smallint, week smallint, game_id text, team text,
    opponent text, offense_snaps integer, offense_snap_pct numeric,
    team_carries integer, carry_share numeric, carries integer,
    rushing_yards integer, yards_per_carry numeric, rushing_tds integer,
    receptions integer, targets integer, receiving_yards integer,
    receiving_tds integer, red_zone_carries integer, red_zone_targets integer,
    completions integer, attempts integer, passing_yards integer,
    passing_tds integer, fantasy_points_ppr numeric, position_week_rank integer,
    routes_run integer, yards_per_route_run numeric, source_updated_at timestamptz
  );

  delete from public.player_season_stats
  where season = v_season and season_type = 'REG';

  insert into public.player_season_stats (
    player_id, import_run_id, season, season_type, recent_team, games,
    offense_snaps, offense_snap_pct, carries, carry_share, rushing_yards,
    yards_per_carry, rushing_tds, receptions, targets, receiving_yards,
    receiving_tds, red_zone_carries, red_zone_targets, completions, attempts,
    passing_yards, passing_tds, total_tds, fantasy_points_ppr,
    fantasy_points_ppr_per_game, position_season_rank, routes_run,
    yards_per_route_run, source_updated_at
  )
  select
    row.player_id, p_run_id, row.season, 'REG', row.recent_team, row.games,
    row.offense_snaps, row.offense_snap_pct, row.carries, row.carry_share,
    row.rushing_yards, row.yards_per_carry, row.rushing_tds, row.receptions,
    row.targets, row.receiving_yards, row.receiving_tds, row.red_zone_carries,
    row.red_zone_targets, row.completions, row.attempts, row.passing_yards,
    row.passing_tds, row.total_tds, row.fantasy_points_ppr,
    row.fantasy_points_ppr_per_game, row.position_season_rank,
    row.routes_run, row.yards_per_route_run, row.source_updated_at
  from jsonb_to_recordset(p_season_stats) as row (
    player_id uuid, season smallint, recent_team text, games integer,
    offense_snaps integer, offense_snap_pct numeric, carries integer,
    carry_share numeric, rushing_yards integer, yards_per_carry numeric,
    rushing_tds integer, receptions integer, targets integer,
    receiving_yards integer, receiving_tds integer, red_zone_carries integer,
    red_zone_targets integer, completions integer, attempts integer,
    passing_yards integer, passing_tds integer, total_tds integer,
    fantasy_points_ppr numeric, fantasy_points_ppr_per_game numeric,
    position_season_rank integer, routes_run integer,
    yards_per_route_run numeric, source_updated_at timestamptz
  );

  update public.stats_import_runs
  set status = 'completed',
      game_rows = jsonb_array_length(p_game_stats),
      season_rows = jsonb_array_length(p_season_stats),
      completed_at = now()
  where id = p_run_id;
end;
$$;

alter table public.stats_import_runs enable row level security;
alter table public.player_game_stats enable row level security;
alter table public.player_season_stats enable row level security;

revoke all on table public.stats_import_runs from anon, authenticated;
revoke all on table public.player_game_stats from anon, authenticated;
revoke all on table public.player_season_stats from anon, authenticated;
revoke execute on function public.replace_nflverse_season_stats(bigint, jsonb, jsonb)
from public, anon, authenticated;

grant all on table public.stats_import_runs to service_role;
grant all on table public.player_game_stats to service_role;
grant all on table public.player_season_stats to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.replace_nflverse_season_stats(bigint, jsonb, jsonb)
to service_role;
