-- Lightweight custom rankings for the 12-team, full-PPR, 1-QB redraft MVP.
-- Apply manually after 202612060001_add_trade_value_history.sql.

create table public.ranking_profiles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  league_format text not null check (league_format = 'redraft'),
  scoring_format text not null check (scoring_format in ('standard', 'half_ppr', 'ppr')),
  quarterback_format text not null check (quarterback_format in ('one_qb', 'superflex')),
  league_size smallint not null check (league_size in (8, 10, 12, 14, 16)),
  updated_at timestamptz not null default now()
);

create table public.ranking_tiers (
  profile_id uuid not null references public.ranking_profiles(id) on delete cascade,
  tier_key text not null,
  name text not null,
  sort_order smallint not null check (sort_order > 0),
  rank_start smallint not null check (rank_start > 0),
  rank_end smallint not null check (rank_end >= rank_start),
  score_high numeric(5, 1) not null check (score_high between 0 and 100),
  score_low numeric(5, 1) not null check (score_low between 0 and 100 and score_low <= score_high),
  primary key (profile_id, tier_key),
  unique (profile_id, sort_order)
);

create table public.custom_player_rankings (
  profile_id uuid not null references public.ranking_profiles(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete restrict,
  overall_rank smallint not null check (overall_rank > 0),
  positional_rank smallint not null check (positional_rank > 0),
  tier_key text not null,
  custom_ranking_score numeric(5, 1) not null check (custom_ranking_score between 0 and 100),
  manual_score_override boolean not null default false,
  generated_from_projection boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (profile_id, player_id),
  unique (profile_id, overall_rank),
  foreign key (profile_id, tier_key)
    references public.ranking_tiers(profile_id, tier_key) on delete restrict
);

insert into public.ranking_profiles (
  id, slug, name, league_format, scoring_format, quarterback_format, league_size
) values (
  '10000000-0000-4000-8000-000000000001',
  'redraft-12-ppr-one-qb',
  'My Rankings — 12 Team PPR 1 QB',
  'redraft', 'ppr', 'one_qb', 12
) on conflict (slug) do nothing;

create or replace function public.save_custom_rankings(
  p_profile_slug text,
  p_tiers jsonb,
  p_rankings jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_id uuid;
  v_expected integer;
  v_inserted integer;
begin
  select id into v_profile_id
  from public.ranking_profiles
  where slug = p_profile_slug
  for update;
  if v_profile_id is null then raise exception 'Ranking profile not found'; end if;

  perform pg_advisory_xact_lock(hashtext(v_profile_id::text));

  select count(*) into v_expected from jsonb_array_elements(p_rankings);
  if v_expected > 0 and exists (
    select 1
    from jsonb_to_recordset(p_rankings) as item(sleeper_player_id text, overall_rank integer)
    group by item.overall_rank having count(*) > 1
  ) then raise exception 'Duplicate overall ranks are not allowed'; end if;
  if v_expected > 0 and (
    select min(item.overall_rank) <> 1 or max(item.overall_rank) <> v_expected
    from jsonb_to_recordset(p_rankings) as item(overall_rank integer)
  ) then raise exception 'Overall ranks must be contiguous starting at 1'; end if;

  delete from public.custom_player_rankings where profile_id = v_profile_id;
  delete from public.ranking_tiers where profile_id = v_profile_id;

  insert into public.ranking_tiers (
    profile_id, tier_key, name, sort_order, rank_start, rank_end, score_high, score_low
  )
  select v_profile_id, tier.tier_key, tier.name, tier.sort_order,
         tier.rank_start, tier.rank_end, tier.score_high, tier.score_low
  from jsonb_to_recordset(p_tiers) as tier(
    tier_key text, name text, sort_order smallint, rank_start smallint,
    rank_end smallint, score_high numeric, score_low numeric
  );

  insert into public.custom_player_rankings (
    profile_id, player_id, overall_rank, positional_rank, tier_key,
    custom_ranking_score, manual_score_override, generated_from_projection
  )
  select
    v_profile_id, identity.player_id, ranking.overall_rank, ranking.positional_rank,
    ranking.tier_key, ranking.custom_ranking_score,
    ranking.manual_score_override, ranking.generated_from_projection
  from jsonb_to_recordset(p_rankings) as ranking(
    sleeper_player_id text, overall_rank smallint, positional_rank smallint,
    tier_key text, custom_ranking_score numeric,
    manual_score_override boolean, generated_from_projection boolean
  )
  join public.player_external_ids identity
    on identity.provider_key = 'sleeper'
   and identity.external_id = ranking.sleeper_player_id;

  get diagnostics v_inserted = row_count;
  if v_inserted <> v_expected then
    raise exception 'One or more Sleeper player IDs have not been synchronized';
  end if;

  update public.ranking_profiles set updated_at = now() where id = v_profile_id;
end;
$$;

alter table public.ranking_profiles enable row level security;
alter table public.ranking_tiers enable row level security;
alter table public.custom_player_rankings enable row level security;

revoke all on table public.ranking_profiles from anon, authenticated;
revoke all on table public.ranking_tiers from anon, authenticated;
revoke all on table public.custom_player_rankings from anon, authenticated;
revoke all on function public.save_custom_rankings(text, jsonb, jsonb) from public;
grant all on table public.ranking_profiles to service_role;
grant all on table public.ranking_tiers to service_role;
grant all on table public.custom_player_rankings to service_role;
grant execute on function public.save_custom_rankings(text, jsonb, jsonb) to service_role;

create view public.current_player_rankings
with (security_barrier = true)
as
select
  profile.slug as profile_slug,
  profile.league_format,
  profile.scoring_format,
  profile.quarterback_format,
  profile.league_size,
  profile.updated_at,
  identity.external_id as sleeper_player_id,
  ranking.overall_rank,
  ranking.positional_rank,
  tier.name as tier_name,
  ranking.tier_key,
  ranking.custom_ranking_score,
  ranking.manual_score_override,
  ranking.generated_from_projection
from public.ranking_profiles profile
join public.custom_player_rankings ranking on ranking.profile_id = profile.id
join public.ranking_tiers tier
  on tier.profile_id = ranking.profile_id and tier.tier_key = ranking.tier_key
join public.player_external_ids identity
  on identity.player_id = ranking.player_id and identity.provider_key = 'sleeper';

revoke all on public.current_player_rankings from public;
grant select on public.current_player_rankings to service_role;
