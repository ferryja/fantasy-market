"use client";

import { useEffect, useMemo, useState } from "react";

import { PlayerPhoto } from "./player-photo";
import {
  DEFAULT_TRADE_SETTINGS,
  addPlayerToTrade,
  analyzeTrade,
  buildTradeRankings,
  type LeagueSize,
  type QuarterbackFormat,
  type RankedTradePlayer,
  type TradePlayerInput,
  type TradePosition,
  type TradeScoringFormat,
  type TradeSettings,
} from "../../lib/trade-value";

interface TradeCalculatorProps {
  players: TradePlayerInput[];
  projectionBasis: "remaining_weeks" | "full_season";
  projectionWeeks: number[];
  sourceUpdatedAt: string | null;
}

type TradeSide = "team_a" | "team_b";
type SortKey = "overallRank" | "positionRank" | "tradeValue" | "customRankingScore" | "projectedValueScore" | "change7d" | "change30d" | "adp";
type HistoricalChanges = Record<string, { change7d: number | null; change30d: number | null }>;
const POSITIONS: Array<"ALL" | TradePosition> = ["ALL", "QB", "RB", "WR", "TE", "K", "DST"];

function displayValue(value: number | null): string {
  return value === null ? "Unavailable" : value.toFixed(1);
}

function displayChange(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

function valueSourceLabel(player: RankedTradePlayer): string {
  if (player.valueSource === "blended") return "60% custom / 40% projection";
  if (player.valueSource === "custom_only") return "Custom-only";
  if (player.valueSource === "projection_only") {
    return player.rankingProfileFallback
      ? "Projection-only · ranking profile fallback"
      : "Projection-only";
  }
  return "Insufficient data";
}

function selectedPlayerCard(
  player: RankedTradePlayer,
  remove: (playerId: string) => void,
) {
  return (
    <article className="trade-selected-player" key={player.playerId}>
      <PlayerPhoto playerId={player.playerId} playerName={player.fullName} />
      <div>
        <strong>{player.fullName}</strong>
        <span>
          {player.team ?? "FA"} · {player.position} · {player.overallRank ? `#${player.overallRank}` : "Unranked"}
        </span>
      </div>
      <b>{displayValue(player.tradeValue)}</b>
      <small className="trade-value-breakdown">
        Custom {displayValue(player.customRankingScore)} · Projection {displayValue(player.projectedValueScore)} · {valueSourceLabel(player)}
      </small>
      <button aria-label={`Remove ${player.fullName}`} onClick={() => remove(player.playerId)} type="button">
        ×
      </button>
    </article>
  );
}

function PlayerPicker({
  label,
  side,
  rankings,
  selectedIds,
  onAdd,
}: {
  label: string;
  side: TradeSide;
  rankings: RankedTradePlayer[];
  selectedIds: Set<string>;
  onAdd: (playerId: string, side: TradeSide) => void;
}) {
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<"ALL" | TradePosition>("ALL");
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matches = rankings
    .filter(
      (player) =>
        (position === "ALL" || player.position === position) &&
        (!normalizedQuery || player.fullName.toLocaleLowerCase().includes(normalizedQuery)),
    )
    .slice(0, 12);

  return (
    <div className="trade-player-picker">
      <label>
        <span>Search {label}</span>
        <input
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search player name"
          type="search"
          value={query}
        />
      </label>
      <label>
        <span>Position</span>
        <select
          onChange={(event) => setPosition(event.target.value as "ALL" | TradePosition)}
          value={position}
        >
          {POSITIONS.map((option) => (
            <option key={option} value={option}>
              {option === "ALL" ? "All positions" : option}
            </option>
          ))}
        </select>
      </label>
      <div aria-label={`${label} search results`} className="trade-picker-results">
        {matches.length === 0 ? (
          <p>No matching players.</p>
        ) : (
          matches.map((player) => {
            const selected = selectedIds.has(player.playerId);
            return (
              <button
                disabled={selected}
                key={player.playerId}
                onClick={() => onAdd(player.playerId, side)}
                type="button"
              >
                <span>
                  <strong>{player.fullName}</strong>
                  <small>{player.team ?? "FA"} · {player.position}</small>
                </span>
                <b>{selected ? "Added" : displayValue(player.tradeValue)}</b>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function TradeSidePanel({
  heading,
  side,
  playerIds,
  rankings,
  allSelectedIds,
  onAdd,
  onRemove,
  rawTotal,
  adjustedTotal,
}: {
  heading: string;
  side: TradeSide;
  playerIds: string[];
  rankings: RankedTradePlayer[];
  allSelectedIds: Set<string>;
  onAdd: (playerId: string, side: TradeSide) => void;
  onRemove: (playerId: string, side: TradeSide) => void;
  rawTotal: number;
  adjustedTotal: number;
}) {
  const playerById = new Map(rankings.map((player) => [player.playerId, player]));
  return (
    <section className="trade-side-panel">
      <header>
        <div>
          <span>{side === "team_a" ? "Team A" : "Team B"}</span>
          <h2>{heading}</h2>
        </div>
        <div className="trade-side-total">
          <small>Adjusted total</small>
          <strong>{adjustedTotal.toFixed(1)}</strong>
          <span>Raw {rawTotal.toFixed(1)}</span>
        </div>
      </header>
      <div className="trade-selected-list">
        {playerIds.length === 0 ? (
          <p className="trade-empty-selection">No players selected.</p>
        ) : (
          playerIds.map((playerId) => {
            const player = playerById.get(playerId);
            return player ? selectedPlayerCard(player, (id) => onRemove(id, side)) : null;
          })
        )}
      </div>
      <PlayerPicker
        label={side === "team_a" ? "players to receive" : "players to give"}
        onAdd={onAdd}
        rankings={rankings}
        selectedIds={allSelectedIds}
        side={side}
      />
    </section>
  );
}

export function TradeCalculator({
  players,
  projectionBasis,
  projectionWeeks,
  sourceUpdatedAt,
}: TradeCalculatorProps) {
  const [settings, setSettings] = useState<TradeSettings>(DEFAULT_TRADE_SETTINGS);
  const [teamA, setTeamA] = useState<string[]>([]);
  const [teamB, setTeamB] = useState<string[]>([]);
  const [rankingQuery, setRankingQuery] = useState("");
  const [rankingPosition, setRankingPosition] = useState<"ALL" | TradePosition>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("overallRank");
  const [sortDescending, setSortDescending] = useState(false);
  const [historicalChanges, setHistoricalChanges] = useState<HistoricalChanges>({});
  const [historyAvailable, setHistoryAvailable] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      scoringFormat: settings.scoringFormat,
      quarterbackFormat: settings.quarterbackFormat,
      leagueSize: String(settings.leagueSize),
    });
    fetch(`/api/trade-values/history?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("History unavailable");
        return response.json() as Promise<{ changes: HistoricalChanges }>;
      })
      .then((payload) => {
        setHistoricalChanges(payload.changes);
        setHistoryAvailable(true);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setHistoryAvailable(false);
      });
    return () => controller.abort();
  }, [settings.leagueSize, settings.quarterbackFormat, settings.scoringFormat]);

  const rankings = useMemo(() => buildTradeRankings(players, settings), [players, settings]);
  const analysis = useMemo(() => analyzeTrade(teamA, teamB, rankings), [teamA, teamB, rankings]);
  const allSelectedIds = useMemo(() => new Set([...teamA, ...teamB]), [teamA, teamB]);

  function addPlayer(playerId: string, side: TradeSide) {
    const next = addPlayerToTrade(teamA, teamB, playerId, side);
    setTeamA(next.teamA);
    setTeamB(next.teamB);
  }

  function removePlayer(playerId: string, side: TradeSide) {
    if (side === "team_a") setTeamA((current) => current.filter((id) => id !== playerId));
    else setTeamB((current) => current.filter((id) => id !== playerId));
  }

  function setSort(nextKey: SortKey) {
    if (nextKey === sortKey) setSortDescending((current) => !current);
    else {
      setSortKey(nextKey);
      setSortDescending(nextKey === "tradeValue");
    }
  }

  const normalizedRankingQuery = rankingQuery.trim().toLocaleLowerCase();
  const sortableValue = (player: RankedTradePlayer): number | null => {
    if (sortKey === "adp") return player.adp[settings.scoringFormat];
    if (sortKey === "change7d" || sortKey === "change30d") {
      return historicalChanges[player.playerId]?.[sortKey] ?? null;
    }
    return player[sortKey];
  };
  const visibleRankings = rankings
    .filter(
      (player) =>
        (rankingPosition === "ALL" || player.position === rankingPosition) &&
        (!normalizedRankingQuery ||
          player.fullName.toLocaleLowerCase().includes(normalizedRankingQuery)),
    )
    .sort((left, right) => {
      const leftValue = sortableValue(left);
      const rightValue = sortableValue(right);
      if (leftValue === null) return rightValue === null ? 0 : 1;
      if (rightValue === null) return -1;
      const result = leftValue - rightValue;
      return sortDescending ? -result : result;
    });
  const maximumAdjusted = Math.max(1, analysis.teamA.adjustedTotal, analysis.teamB.adjustedTotal);
  const projectionLabel =
    projectionBasis === "remaining_weeks" && projectionWeeks.length
      ? `Weeks ${projectionWeeks[0]}–${projectionWeeks.at(-1)}`
      : "Full-season projections";
  const updatedLabel = sourceUpdatedAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(sourceUpdatedAt))
    : "Unavailable";

  return (
    <div className="trade-calculator">
      <section aria-labelledby="league-settings-heading" className="trade-settings-panel">
        <div>
          <span className="section-eyebrow">Model configuration</span>
          <h2 id="league-settings-heading">League Settings</h2>
        </div>
        <div className="trade-settings-grid">
          <label>
            <span>League format</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  leagueFormat: event.target.value as "redraft",
                }))
              }
              value={settings.leagueFormat}
            >
              <option value="redraft">Redraft</option>
              <option disabled value="dynasty">Dynasty — unsupported</option>
            </select>
          </label>
          <label>
            <span>Scoring</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  scoringFormat: event.target.value as TradeScoringFormat,
                }))
              }
              value={settings.scoringFormat}
            >
              <option value="standard">Standard</option>
              <option value="half_ppr">Half PPR</option>
              <option value="ppr">Full PPR</option>
            </select>
          </label>
          <label>
            <span>Quarterbacks</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  quarterbackFormat: event.target.value as QuarterbackFormat,
                }))
              }
              value={settings.quarterbackFormat}
            >
              <option value="one_qb">1 QB</option>
              <option value="superflex">Superflex / 2 QB</option>
            </select>
          </label>
          <label>
            <span>League size</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  leagueSize: Number(event.target.value) as LeagueSize,
                }))
              }
              value={settings.leagueSize}
            >
              {[8, 10, 12, 14, 16].map((size) => (
                <option key={size} value={size}>{size} teams</option>
              ))}
            </select>
          </label>
        </div>
        <p className="trade-settings-note">
          Dynasty is visible but disabled until a licensed long-term valuation model is integrated.
          Supported redraft values update immediately for scoring, QB format, and league size.
        </p>
      </section>

      <div className="trade-action-bar">
        <button onClick={() => { setTeamA([]); setTeamB([]); }} type="button">Clear Trade</button>
        <button onClick={() => { setTeamA(teamB); setTeamB(teamA); }} type="button">Swap Sides</button>
      </div>

      <div className="trade-sides-grid">
        <TradeSidePanel
          adjustedTotal={analysis.teamA.adjustedTotal}
          allSelectedIds={allSelectedIds}
          heading="Team A — You Receive"
          onAdd={addPlayer}
          onRemove={removePlayer}
          playerIds={teamA}
          rankings={rankings}
          rawTotal={analysis.teamA.rawTotal}
          side="team_a"
        />
        <TradeSidePanel
          adjustedTotal={analysis.teamB.adjustedTotal}
          allSelectedIds={allSelectedIds}
          heading="Team B — You Give"
          onAdd={addPlayer}
          onRemove={removePlayer}
          playerIds={teamB}
          rankings={rankings}
          rawTotal={analysis.teamB.rawTotal}
          side="team_b"
        />
      </div>

      <section aria-live="polite" className="trade-analysis-panel">
        <div className="trade-analysis-heading">
          <div>
            <span className="section-eyebrow">Deterministic analysis</span>
            <h2>{analysis.fairness}</h2>
          </div>
          <div className="trade-difference">
            <small>Adjusted difference</small>
            <strong>{analysis.difference.toFixed(1)}</strong>
            <span>{analysis.percentageDifference.toFixed(1)}%</span>
          </div>
        </div>
        <div aria-label="Trade balance indicator" className="trade-balance">
          <span style={{ width: `${(analysis.teamA.adjustedTotal / maximumAdjusted) * 50}%` }} />
          <i />
          <b style={{ width: `${(analysis.teamB.adjustedTotal / maximumAdjusted) * 50}%` }} />
        </div>
        <p>{analysis.explanation}</p>
        <div className="trade-analysis-metrics">
          <span>Team A raw <b>{analysis.teamA.rawTotal.toFixed(1)}</b></span>
          <span>Team A adjustment <b>+{analysis.teamA.consolidationAdjustment.toFixed(1)}</b></span>
          <span>Team B raw <b>{analysis.teamB.rawTotal.toFixed(1)}</b></span>
          <span>Team B adjustment <b>+{analysis.teamB.consolidationAdjustment.toFixed(1)}</b></span>
        </div>
      </section>

      <section className="trade-model-note">
        <h2>Custom ranking model</h2>
        <p>
          Compatible ranked players use <strong>60% custom ranking score</strong> and
          <strong> 40% projection-over-replacement</strong>, with both components normalized
          to 0–100. ADP remains informational only and is not used in valuation.
        </p>
        <p>
          Custom rankings currently apply only to <strong>12-team, full-PPR, 1-QB redraft</strong>.
          Other settings use projection-only values. Unranked players are projection-only;
          ranked players without projections are custom-only. Every fallback is labeled below.
        </p>
        <p>
          Projection window: <strong>{projectionLabel}</strong>. Last successful source update:
          <strong> {updatedLabel} UTC</strong>. Fairness bands are heuristic: ≤5% fair, ≤12%
          slight, ≤25% moderate, and &gt;25% significant.
        </p>
      </section>

      <section className="trade-rankings-section">
        <div className="trade-rankings-heading">
          <div>
            <span className="section-eyebrow">Player market</span>
            <h2>Trade Value Rankings</h2>
            <p>
              {historyAvailable
                ? "Historical changes appear only after actual 7-day and 30-day snapshots exist."
                : "Historical snapshots are not available until the database migration and refresh workflow run."}
            </p>
          </div>
          <div className="trade-ranking-filters">
            <input
              aria-label="Search trade value rankings"
              onChange={(event) => setRankingQuery(event.target.value)}
              placeholder="Search players"
              type="search"
              value={rankingQuery}
            />
            <select
              aria-label="Filter rankings by position"
              onChange={(event) => setRankingPosition(event.target.value as "ALL" | TradePosition)}
              value={rankingPosition}
            >
              {POSITIONS.map((position) => (
                <option key={position} value={position}>
                  {position === "ALL" ? "All positions" : position}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="trade-rankings-scroll">
          <table className="trade-rankings-table">
            <thead>
              <tr>
                <th><button onClick={() => setSort("overallRank")} type="button">Overall rank</button></th>
                <th>Player</th>
                <th>Position</th>
                <th>NFL team</th>
                <th><button onClick={() => setSort("positionRank")} type="button">Position rank</button></th>
                <th><button onClick={() => setSort("tradeValue")} type="button">Trade value</button></th>
                <th><button onClick={() => setSort("customRankingScore")} type="button">Custom score</button></th>
                <th><button onClick={() => setSort("projectedValueScore")} type="button">Projection score</button></th>
                <th>Value source</th>
                <th><button onClick={() => setSort("change7d")} type="button">7-day change</button></th>
                <th><button onClick={() => setSort("change30d")} type="button">30-day change</button></th>
                <th><button onClick={() => setSort("adp")} type="button">ADP</button></th>
                <th>Add</th>
              </tr>
            </thead>
            <tbody>
              {visibleRankings.map((player) => (
                <tr key={player.playerId}>
                  <td>{player.overallRank ?? "—"}</td>
                  <td>
                    <span className="trade-ranking-player">
                      <PlayerPhoto playerId={player.playerId} playerName={player.fullName} />
                      <span><strong>{player.fullName}</strong>{player.injuryStatus ? <small>{player.injuryStatus}</small> : null}</span>
                    </span>
                  </td>
                  <td><span className={`position-badge position-${player.position.toLowerCase()}`}>{player.position}</span></td>
                  <td>{player.team ?? "FA"}</td>
                  <td>{player.positionRank ?? "—"}</td>
                  <td>{displayValue(player.tradeValue)}</td>
                  <td>{displayValue(player.customRankingScore)}</td>
                  <td>{displayValue(player.projectedValueScore)}</td>
                  <td>{valueSourceLabel(player)}</td>
                  <td>{displayChange(historicalChanges[player.playerId]?.change7d)}</td>
                  <td>{displayChange(historicalChanges[player.playerId]?.change30d)}</td>
                  <td>{player.adp[settings.scoringFormat]?.toFixed(1) ?? "—"}</td>
                  <td className="trade-ranking-actions">
                    <button disabled={allSelectedIds.has(player.playerId)} onClick={() => addPlayer(player.playerId, "team_a")} type="button">A</button>
                    <button disabled={allSelectedIds.has(player.playerId)} onClick={() => addPlayer(player.playerId, "team_b")} type="button">B</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibleRankings.length === 0 ? <p className="trade-empty-rankings">No players match the current filters.</p> : null}
        </div>
      </section>
    </div>
  );
}
