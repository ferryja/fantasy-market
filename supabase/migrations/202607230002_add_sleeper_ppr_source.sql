-- Add Sleeper full-PPR as a distinct ADP source.

insert into public.adp_sources (slug, provider, name, scoring_format)
values ('sleeper-ppr', 'sleeper', 'Sleeper PPR', 'ppr')
on conflict (slug) do update
set provider = excluded.provider,
    name = excluded.name,
    scoring_format = excluded.scoring_format;
