# Trade Calculator model and operations

## Status and source policy

The calculator uses stable Sleeper player IDs and the public Sleeper NFL player payload for identity, roster metadata, injuries, and headshots. Sleeper's official API documentation says the API is read-only, free for non-commercial use, and asks consumers to cache `/players/nfl` rather than calling it on every page view:

- https://docs.sleeper.com/
- https://docs.sleeper.com/#players

Projection and ADP inputs currently come from Sleeper's public `api.sleeper.com/projections` responses. That endpoint works without credentials, but it is **not documented in Sleeper's official API reference**. Therefore:

- It is suitable for development and an initial non-commercial model.
- Commercial production use is blocked pending written confirmation from Sleeper or replacement with a licensed projection source.
- The UI and import fail closed. They never invent a projection or trade value when the source has no value.

No new API credential is required. Existing server-only `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `NFL_SEASON` variables are reused.

## Supported players

The import accepts active QB, RB, WR, TE, K, and DST records. It keeps rostered players and relevant free agents with a top-300 Sleeper ADP or a current projection. This retains rookies, backups, injured players, kickers, defenses, and relevant free agents while excluding thousands of stale unrostered records. Sleeper's ADP sentinel `999` is treated as unavailable.

Bye week is left unavailable because the selected source does not expose a reliable bye-week field in the player payload. It is not fabricated.

## Interactive redraft model v2

For each supported league configuration:

1. Sum remaining weekly projections when the requested season is the current regular season; otherwise use the source's full-season projection.
2. Estimate replacement rank as `league size × starter multiplier`: QB 1.0 (2.0 in Superflex), RB 2.5, WR 3.0, and TE/K/DST 1.0.
3. Compute value over replacement (VOR): `max(0, projected points - replacement points)`.
4. Normalize projection VOR to 0–100 after the existing positional multipliers: QB 0.60, RB 1.00, WR 0.95, TE 0.65, K 0.08, DST 0.08. Superflex doubles the QB multiplier. Scarcity is applied once.
5. Normalize the saved custom ranking score to 0–100 using the editor's nonlinear tier ranges.
6. For a compatible saved ranking, calculate `final = custom score × 0.60 + projection score × 0.40`.

ADP is not part of the interactive valuation formula. It remains visible as informational data and may still be used to decide which unattached players are relevant enough to import.

Custom rankings currently apply only to the `redraft-12-ppr-one-qb` profile. Other formats explicitly fall back to projection-only value. Unranked players use projection-only value; ranked players with no projection use custom-only value; two missing components produce an unavailable value rather than zero. Dynasty remains disabled.

### My Rankings MVP

Review and manually apply `supabase/migrations/202612060002_add_custom_rankings.sql`. The `/rankings` editor is intentionally local-only because the site has no existing administrator authorization:

```bash
RANKINGS_LOCAL_EDITING=true npm run dev
```

The write endpoint also requires development mode and a loopback hostname. Production builds cannot enable writes. Browser roles receive no table or RPC write grants; only the existing server-side Supabase service client can save. The editor initializes from projection-only rankings, supports search, manual rank entry, drag-and-drop ordering, tier creation/rename/reordering, tier assignment, and optional score overrides.

Tier score ranges create larger steps between tiers and gradual interpolation inside each tier. Non-overridden scores are recalculated from the player's current rank and tier. Saving synchronizes canonical Sleeper IDs first and replaces the profile atomically inside one database function.

### Uneven-trade adjustment

Raw values are summed first. The side receiving fewer players gets an 8% premium for each saved roster spot, capped at 20%. This heuristic represents consolidation and replacement-level roster value; it is not scientifically validated.

Fairness categories compare the adjusted difference against the larger adjusted side:

- `<= 5%`: Fair trade
- `<= 12%`: Slight advantage
- `<= 25%`: Moderate advantage
- `> 25%`: Significant advantage

## Storage and history

Apply `supabase/migrations/202612060001_add_trade_value_history.sql` after review. It:

- Extends canonical player records for K/DST and optional profile metadata.
- Creates versioned model, import-run, and append-only value tables.
- Uses a completed-run marker so failed/partial imports never replace the last successful dataset.
- Adds uniqueness constraints and latest/history indexes.
- Exposes server-role-only RPCs for batched metadata updates and actual 7/30-day changes.
- Keeps browser roles locked out with RLS and grants only `service_role` access.

Historical ranking changes remain blank until completed snapshots at least 7 and 30 days old exist.

## Refreshing

Manual development refresh:

```bash
npm run import:trade-values
```

Hosted refresh: `.github/workflows/daily-trade-value-import.yml` runs daily at 07:27 UTC and can be triggered manually. Configure these existing repository secrets:

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`

The workflow passes repository variable `NFL_SEASON`. The importer fetches all source data before starting a snapshot, synchronizes canonical Sleeper identities, inserts rows in chunks, then marks the run completed. Any failure marks that run failed; readers continue to use the previous completed run.

The interactive route also caches its normalized source dataset for one hour and shows an explicit error instead of mock data if refresh fails.

## Known limitations

- Commercial permission for the undocumented Sleeper projection endpoint is unresolved.
- The initial model does not include expert consensus, recent game weighting, schedule strength, workload forecasts, or a licensed injury-impact model.
- Dynasty, TE premium, custom scoring, draft picks, saved/shareable trades, and league imports are intentionally not simulated.
- Bye weeks are unavailable from the chosen source.
- Historical changes require the migration and enough daily completed snapshots.
