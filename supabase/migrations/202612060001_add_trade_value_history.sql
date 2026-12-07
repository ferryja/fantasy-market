-- Expand the canonical player model and add append-only trade-value observations.
-- Apply this migration before enabling the trade-value snapshot workflow.

alter table public.players drop constraint if exists players_position_check;
alter table public.players
  add constraint players_position_check
  check (position in ('QB', 'RB', 'WR', 'TE', 'K', 'DST'));

alter table public.players add column if not exists age numeric(4, 1);
alter table public.players add column if not exists injury_status text;
alter table public.players add column if not exists headshot_url text;
alter table public.players add column if not exists bye_week smallint
  check (bye_week between 1 and 18);

create or replace function public.update_trade_player_profiles(p_players jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update public.players as existing
  set
    team = incoming.team,
    age = incoming.age,
    injury_status = incoming.injury_status,
    headshot_url = incoming.headshot_url,
    bye_week = incoming.bye_week,
    updated_at = now()
  from jsonb_to_recordset(p_players) as incoming(
    id uuid,
    team text,
    age numeric,
    injury_status text,
    headshot_url text,
    bye_week smallint
  )
  where existing.id = incoming.id;
$$;

revoke all on function public.update_trade_player_profiles(jsonb) from public;
grant execute on function public.update_trade_player_profiles(jsonb) to service_role;

create table if not exists public.valuation_models (
  id smallint generated always as identity primary key,
  slug text not null,
  version text not null,
  description text not null,
  formula jsonb not null,
  data_source text not null,
  created_at timestamptz not null default now(),
  unique (slug, version)
);

comment on table public.valuation_models is
  'Versioned, documented formulas used to create fantasy trade values.';

create table if not exists public.trade_value_import_runs (
  id bigint generated always as identity primary key,
  model_id smallint not null references public.valuation_models(id) on delete restrict,
  season smallint not null check (season between 2000 and 2100),
  snapshot_at timestamptz not null unique,
  source_updated_at timestamptz,
  status text not null check (status in ('running', 'completed', 'failed')),
  row_count integer not null default 0 check (row_count >= 0),
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (
    (status = 'running' and completed_at is null)
    or (status in ('completed', 'failed') and completed_at is not null)
  )
);

comment on table public.trade_value_import_runs is
  'A batch is visible to readers only after status becomes completed; failed or partial batches preserve the previous successful dataset.';

create table if not exists public.player_trade_values (
  id bigint generated always as identity primary key,
  run_id bigint not null references public.trade_value_import_runs(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  model_id smallint not null references public.valuation_models(id) on delete restrict,
  season smallint not null check (season between 2000 and 2100),
  league_format text not null check (league_format in ('redraft', 'dynasty')),
  scoring_format text not null check (scoring_format in ('standard', 'half_ppr', 'ppr')),
  quarterback_format text not null check (quarterback_format in ('one_qb', 'superflex')),
  league_size smallint not null check (league_size in (8, 10, 12, 14, 16)),
  trade_value numeric(5, 1) not null check (trade_value between 0 and 100),
  projected_points numeric(7, 2) not null,
  overall_rank smallint not null check (overall_rank > 0),
  position_rank smallint not null check (position_rank > 0),
  data_source text not null,
  snapshot_at timestamptz not null,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (run_id, player_id, scoring_format, quarterback_format, league_size)
);

comment on table public.player_trade_values is
  'Append-only, model-versioned redraft and future dynasty trade-value observations.';

create index if not exists player_trade_values_latest_settings_idx
  on public.player_trade_values (
    season,
    league_format,
    scoring_format,
    quarterback_format,
    league_size,
    snapshot_at desc
  );

create index if not exists player_trade_values_player_history_idx
  on public.player_trade_values (
    player_id,
    model_id,
    scoring_format,
    quarterback_format,
    league_size,
    snapshot_at desc
  );

create index if not exists trade_value_import_runs_completed_idx
  on public.trade_value_import_runs (season, status, snapshot_at desc);

insert into public.valuation_models (
  slug,
  version,
  description,
  formula,
  data_source
)
values (
  'fantasy-iq-redraft',
  '1.0.0',
  '80% remaining projection over position replacement plus 20% Sleeper ADP market signal; QB scarcity increases in Superflex. Values normalize to 0-100 per league configuration.',
  '{"projection_weight":0.8,"adp_weight":0.2,"position_multipliers":{"QB":0.6,"RB":1.0,"WR":0.95,"TE":0.65,"K":0.08,"DST":0.08},"superflex_qb_multiplier":2.0,"consolidation_per_roster_spot":0.08,"consolidation_cap":0.20}'::jsonb,
  'Sleeper public NFL player and projection APIs'
)
on conflict (slug, version) do nothing;

create or replace function public.get_trade_value_changes(
  p_season smallint,
  p_scoring_format text,
  p_quarterback_format text,
  p_league_size smallint
)
returns table (
  sleeper_player_id text,
  change_7d numeric,
  change_30d numeric
)
language sql
security definer
set search_path = public
as $$
  with latest_run as (
    select run.id, run.snapshot_at
    from public.trade_value_import_runs run
    join public.valuation_models model on model.id = run.model_id
    where run.status = 'completed'
      and run.season = p_season
      and model.slug = 'fantasy-iq-redraft'
    order by run.snapshot_at desc
    limit 1
  ),
  prior_7 as (
    select run.id
    from public.trade_value_import_runs run, latest_run latest
    where run.status = 'completed'
      and run.season = p_season
      and run.model_id = (select model_id from public.trade_value_import_runs where id = latest.id)
      and run.snapshot_at <= latest.snapshot_at - interval '7 days'
    order by run.snapshot_at desc
    limit 1
  ),
  prior_30 as (
    select run.id
    from public.trade_value_import_runs run, latest_run latest
    where run.status = 'completed'
      and run.season = p_season
      and run.model_id = (select model_id from public.trade_value_import_runs where id = latest.id)
      and run.snapshot_at <= latest.snapshot_at - interval '30 days'
    order by run.snapshot_at desc
    limit 1
  )
  select
    identity.external_id,
    case when seven.trade_value is null then null else latest_value.trade_value - seven.trade_value end,
    case when thirty.trade_value is null then null else latest_value.trade_value - thirty.trade_value end
  from latest_run latest
  join public.player_trade_values latest_value
    on latest_value.run_id = latest.id
   and latest_value.league_format = 'redraft'
   and latest_value.scoring_format = p_scoring_format
   and latest_value.quarterback_format = p_quarterback_format
   and latest_value.league_size = p_league_size
  join public.player_external_ids identity
    on identity.player_id = latest_value.player_id
   and identity.provider_key = 'sleeper'
  left join public.player_trade_values seven
    on seven.run_id = (select id from prior_7)
   and seven.player_id = latest_value.player_id
   and seven.scoring_format = p_scoring_format
   and seven.quarterback_format = p_quarterback_format
   and seven.league_size = p_league_size
  left join public.player_trade_values thirty
    on thirty.run_id = (select id from prior_30)
   and thirty.player_id = latest_value.player_id
   and thirty.scoring_format = p_scoring_format
   and thirty.quarterback_format = p_quarterback_format
   and thirty.league_size = p_league_size;
$$;

revoke all on function public.get_trade_value_changes(smallint, text, text, smallint) from public;
grant execute on function public.get_trade_value_changes(smallint, text, text, smallint) to service_role;

alter table public.valuation_models enable row level security;
alter table public.trade_value_import_runs enable row level security;
alter table public.player_trade_values enable row level security;

revoke all on table public.valuation_models from anon, authenticated;
revoke all on table public.trade_value_import_runs from anon, authenticated;
revoke all on table public.player_trade_values from anon, authenticated;

grant all on table public.valuation_models to service_role;
grant all on table public.trade_value_import_runs to service_role;
grant all on table public.player_trade_values to service_role;
grant usage, select on all sequences in schema public to service_role;
