-- Underdog's standard NFL Best Ball slate uses half-PPR scoring.
-- Snapshots are append-only so player ADP history can power trend charts.

insert into public.adp_sources (
    slug,
    provider,
    name,
    scoring_format
)
values (
    'underdog-half-ppr',
    'underdog',
    'Underdog NFL Best Ball Half-PPR',
    'half_ppr'
)
on conflict (slug) do update
    set
        provider = excluded.provider,
        name = excluded.name,
        scoring_format = excluded.scoring_format;
