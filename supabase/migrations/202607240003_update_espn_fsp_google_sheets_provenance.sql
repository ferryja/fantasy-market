-- The ESPN values still originate from Fantasy Six Pack, but the scheduled
-- importer now reads the user's published Google Sheets CSV mirror.

update public.adp_sources
set name = 'ESPN ADP via Fantasy Six Pack (Google Sheets)'
where slug = 'espn-fsp';
