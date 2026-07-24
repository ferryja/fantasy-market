-- Separate canonical NFL players from provider-specific identifiers.

create table if not exists public.player_external_ids (
    player_id uuid not null references public.players (id) on delete cascade,
    provider_key text not null check (btrim(provider_key) <> ''),
    external_id text not null check (btrim(external_id) <> ''),
    created_at timestamptz not null default now(),
    primary key (provider_key, external_id),
    unique (player_id, provider_key)
);

comment on table public.player_external_ids is
'Maps provider-specific player identifiers to one canonical NFL player.';

insert into public.player_external_ids (
    player_id,
    provider_key,
    external_id
)
select
    id,
    'sleeper' as provider_key,
    sleeper_id
from public.players
where sleeper_id is not null
on conflict (provider_key, external_id) do update
    set player_id = excluded.player_id;

-- Keep this deprecated column temporarily for zero-downtime compatibility with
-- the currently deployed application. New code reads and writes the mapping
-- table.
alter table public.players alter column sleeper_id drop not null;

comment on column public.players.sleeper_id is
'Deprecated compatibility copy. Use player_external_ids instead.';

create or replace function public.upsert_players_for_provider(
    p_provider text,
    p_players jsonb
)
returns table (external_id text, player_id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_player jsonb;
  v_external_id text;
  v_requested_player_id uuid;
  v_player_id uuid;
begin
  if btrim(coalesce(p_provider, '')) = '' then
    raise exception 'Provider is required';
  end if;

  if jsonb_typeof(p_players) is distinct from 'array' then
    raise exception 'Players must be a JSON array';
  end if;

  for v_player in
    select value
    from jsonb_array_elements(p_players)
  loop
    v_external_id := btrim(coalesce(v_player ->> 'external_id', ''));
    if v_external_id = '' then
      raise exception 'External player id is required';
    end if;

    v_requested_player_id := nullif(
      v_player ->> 'canonical_player_id',
      ''
    )::uuid;

    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(p_provider || ':' || v_external_id, 0)
    );

    select identity.player_id
    into v_player_id
    from public.player_external_ids as identity
    where identity.provider_key = p_provider
      and identity.external_id = v_external_id;

    if v_player_id is not null
      and v_requested_player_id is not null
      and v_player_id <> v_requested_player_id then
      raise exception
        'External player %.% is already linked to another canonical player',
        p_provider,
        v_external_id;
    end if;

    if v_player_id is null then
      v_player_id := v_requested_player_id;

      if v_player_id is null then
        insert into public.players (
          sleeper_id,
          first_name,
          last_name,
          full_name,
          position,
          team
        )
        values (
          case when p_provider = 'sleeper' then v_external_id end,
          v_player ->> 'first_name',
          v_player ->> 'last_name',
          v_player ->> 'full_name',
          v_player ->> 'position',
          nullif(v_player ->> 'team', '')
        )
        returning id into v_player_id;
      elsif not exists (
        select 1
        from public.players as player
        where player.id = v_player_id
      ) then
        raise exception 'Canonical player % does not exist', v_player_id;
      end if;

      insert into public.player_external_ids (
        player_id,
        provider_key,
        external_id
      )
      values (v_player_id, p_provider, v_external_id);
    end if;

    update public.players
    set sleeper_id = case
          when p_provider = 'sleeper' then v_external_id
          else sleeper_id
        end,
        first_name = v_player ->> 'first_name',
        last_name = v_player ->> 'last_name',
        full_name = v_player ->> 'full_name',
        position = v_player ->> 'position',
        team = nullif(v_player ->> 'team', '')
    where id = v_player_id;

    external_id := v_external_id;
    player_id := v_player_id;
    return next;
  end loop;
end;
$$;

alter table public.player_external_ids enable row level security;

revoke all on table public.player_external_ids from anon, authenticated;
revoke execute on function public.upsert_players_for_provider(text, jsonb)
from public, anon, authenticated;

grant all on table public.player_external_ids to service_role;
grant execute on function public.upsert_players_for_provider(text, jsonb)
to service_role;
