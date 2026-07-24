-- ESPN ADP values republished by Fantasy Six Pack.
-- The importer fetches Fantasy Six Pack, not ESPN directly.

insert into public.adp_sources (
    slug,
    provider,
    name,
    scoring_format
)
values (
    'espn-fsp',
    'fantasysixpack',
    'ESPN ADP via Fantasy Six Pack',
    'ppr'
)
on conflict (slug) do update
    set
        provider = excluded.provider,
        name = excluded.name,
        scoring_format = excluded.scoring_format;
