"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";

import {
  DEFAULT_RANKING_TIERS,
  initializeRankingsFromProjections,
  moveRanking,
  parseRankingCsvImport,
  recalculateRankingScores,
  rankingConsistencyWarnings,
  suggestedRankingScore,
  tierForRank,
  type EditableRanking,
  type RankingCsvImportPreview,
  type RankingTier,
} from "../../lib/rankings";
import {
  buildTradeRankings,
  DEFAULT_TRADE_SETTINGS,
  type TradePlayerInput,
  type TradePosition,
} from "../../lib/trade-value";
import { PlayerPhoto } from "./player-photo";

interface MyRankingsProps {
  players: TradePlayerInput[];
  initialRankings: EditableRanking[];
  initialTiers: RankingTier[];
  editingEnabled: boolean;
  setupMessage: string | null;
}

const POSITIONS: Array<"ALL" | TradePosition> = ["ALL", "QB", "RB", "WR", "TE", "K", "DST"];
const PAGE_SIZE = 100;

function automaticallyScore(rows: EditableRanking[], tiers: RankingTier[]): EditableRanking[] {
  return recalculateRankingScores(rows, tiers);
}

interface CsvImportPreviewProps {
  preview: RankingCsvImportPreview;
  onCancel: () => void;
  onConfirm: () => void;
}

export function CsvImportPreview({ preview, onCancel, onConfirm }: CsvImportPreviewProps) {
  return (
    <section aria-label="CSV import preview" className="ranking-import-preview">
      <header>
        <div>
          <span className="section-eyebrow">CSV import preview</span>
          <h2>
            Matched: {preview.matchedCount} · Skipped: {preview.skippedPlayers.length} · Tiers: {preview.tiers.length} · Errors: {preview.errors.length}
          </h2>
        </div>
        <button onClick={onCancel} type="button">Cancel</button>
      </header>
      {preview.skippedPlayers.length ? (
        <div className="ranking-import-warnings">
          <strong>Skipped unmatched players</strong>
          <ul>
            {preview.skippedPlayers.map((player) => (
              <li key={player.playerId}>{player.name} ({player.playerId})</li>
            ))}
          </ul>
        </div>
      ) : null}
      {preview.errors.length ? (
        <div className="ranking-import-errors">
          <strong>Blocking errors</strong>
          <ul>{preview.errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}</ul>
        </div>
      ) : (
        <p>This will replace the current rankings when confirmed. It will not be saved until you use Save rankings.</p>
      )}
      <button
        disabled={Boolean(preview.errors.length) || !preview.matchedCount}
        onClick={onConfirm}
        type="button"
      >
        Confirm import
      </button>
    </section>
  );
}

export function MyRankings({
  players,
  initialRankings,
  initialTiers,
  editingEnabled,
  setupMessage,
}: MyRankingsProps) {
  const [rankings, setRankings] = useState<EditableRanking[]>(initialRankings);
  const [tiers, setTiers] = useState<RankingTier[]>(initialTiers.length ? initialTiers : DEFAULT_RANKING_TIERS);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<"ALL" | TradePosition>("ALL");
  const [page, setPage] = useState(0);
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importPreview, setImportPreview] = useState<RankingCsvImportPreview | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const playerById = useMemo(() => new Map(players.map((player) => [player.playerId, player])), [players]);
  const projectionRankings = useMemo(
    () => buildTradeRankings(players, DEFAULT_TRADE_SETTINGS),
    [players],
  );
  const rankedIds = useMemo(() => new Set(rankings.map((row) => row.playerId)), [rankings]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredRankings = rankings.filter((row) => {
    const player = playerById.get(row.playerId);
    return Boolean(
      player &&
        (position === "ALL" || player.position === position) &&
        (!normalizedQuery || player.fullName.toLocaleLowerCase().includes(normalizedQuery)),
    );
  });
  const visibleRankings = filteredRankings.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const unranked = players.filter(
    (player) =>
      !rankedIds.has(player.playerId) &&
      (position === "ALL" || player.position === position) &&
      (!normalizedQuery || player.fullName.toLocaleLowerCase().includes(normalizedQuery)),
  );
  const warnings = rankingConsistencyWarnings(rankings);

  function replaceRankings(next: EditableRanking[]) {
    setRankings(automaticallyScore(next, tiers));
    setStatus("Unsaved changes");
  }

  function initialize() {
    const initialized = initializeRankingsFromProjections(
      projectionRankings.map((player) => ({
        playerId: player.playerId,
        position: player.position,
        projectedValueScore: player.projectedValueScore,
      })),
      tiers,
    );
    setRankings(initialized.ranked);
    setPage(0);
    setStatus(`Initialized ${initialized.ranked.length} players from projection-only values. Save to persist them.`);
  }

  function move(playerId: string, rank: number) {
    replaceRankings(moveRanking(rankings, playerId, rank));
  }

  function updateTier(playerId: string, tierId: string) {
    replaceRankings(rankings.map((row) => (row.playerId === playerId ? { ...row, tierId } : row)));
  }

  function updateScore(playerId: string, value: string) {
    const score = Math.min(100, Math.max(0, Number(value)));
    setRankings((current) =>
      current.map((row) =>
        row.playerId === playerId ? { ...row, score, manualScoreOverride: true } : row,
      ),
    );
    setStatus("Unsaved changes");
  }

  function resetAutomaticScore(playerId: string) {
    setRankings((current) =>
      recalculateRankingScores(
        current.map((row) =>
          row.playerId === playerId ? { ...row, manualScoreOverride: false } : row,
        ),
        tiers,
      ),
    );
    setStatus("Unsaved changes");
  }

  function addPlayer(playerId: string) {
    const player = playerById.get(playerId);
    if (!player) return;
    const overallRank = rankings.length + 1;
    const tier = tierForRank(overallRank, tiers);
    replaceRankings([
      ...rankings,
      {
        playerId,
        overallRank,
        position: player.position,
        tierId: tier.id,
        score: suggestedRankingScore(overallRank, tier.id, tiers),
        manualScoreOverride: false,
        notes: "",
      },
    ]);
  }

  function removePlayer(playerId: string) {
    const next = rankings
      .filter((row) => row.playerId !== playerId)
      .map((row, index) => ({ ...row, overallRank: index + 1 }));
    replaceRankings(next);
  }

  function renameTier(tierId: string, name: string) {
    setTiers((current) => current.map((tier) => (tier.id === tierId ? { ...tier, name } : tier)));
    setStatus("Unsaved changes");
  }

  function shiftTier(tierId: string, direction: -1 | 1) {
    const reordered = [...tiers];
    const index = reordered.findIndex((tier) => tier.id === tierId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= reordered.length) return;
    const scoreBands = [...tiers]
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map(({ scoreHigh, scoreLow }) => ({ scoreHigh, scoreLow }));
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    const normalized = reordered.map((tier, tierIndex) => ({
      ...tier,
      ...scoreBands[tierIndex],
      sortOrder: tierIndex + 1,
    }));
    setTiers(normalized);
    setRankings(automaticallyScore(rankings, normalized));
    setStatus("Unsaved changes");
  }

  function addTier() {
    const id = `tier-${Date.now()}`;
    const lastTier = tiers.at(-1);
    const scoreHigh = Math.max(1, (lastTier?.scoreLow ?? 50) - 1);
    const scoreLow = Math.max(0, scoreHigh - 8);
    setTiers([
      ...tiers,
      {
        id,
        name: "New tier",
        sortOrder: tiers.length + 1,
        rankStart: 1,
        rankEnd: Math.max(1, players.length),
        scoreHigh,
        scoreLow,
      },
    ]);
    setStatus("Unsaved changes");
  }

  async function previewCsvImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setImportPreview(parseRankingCsvImport(await file.text(), players));
      setStatus(null);
    } catch (error) {
      setImportPreview({
        matchedCount: 0,
        skippedPlayers: [],
        rankings: [],
        tiers: [],
        errors: [error instanceof Error ? error.message : "Could not read the CSV file."],
      });
    }
  }

  function closeImportPreview() {
    setImportPreview(null);
    if (csvInputRef.current) csvInputRef.current.value = "";
  }

  function confirmCsvImport() {
    if (!importPreview || importPreview.errors.length || !importPreview.matchedCount) return;
    setTiers(importPreview.tiers);
    setRankings(importPreview.rankings);
    setQuery("");
    setPosition("ALL");
    setPage(0);
    setStatus(`Imported ${importPreview.matchedCount} players. Review the rankings, then Save rankings to persist them.`);
    closeImportPreview();
  }

  async function save() {
    setSaving(true);
    setStatus(null);
    try {
      const response = await fetch("/api/rankings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tiers, rankings }),
      });
      const payload = (await response.json()) as { saved?: number; error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Save failed");
      setStatus(`Saved ${payload.saved ?? rankings.length} rankings. The calculator now uses these values.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="my-rankings-editor">
      <section className="ranking-editor-toolbar">
        <div>
          <span className="section-eyebrow">Default profile</span>
          <h2>12-team · Full PPR · 1 QB · Redraft</h2>
          <p>Custom scores are normalized to 0–100. Same-tier movement is gradual; tier changes create larger value steps.</p>
        </div>
        {editingEnabled ? (
          <div className="ranking-editor-actions">
            <button onClick={initialize} type="button">Initialize from projections</button>
            <button onClick={() => csvInputRef.current?.click()} type="button">Import CSV</button>
            <input
              accept=".csv,text/csv"
              className="ranking-csv-input"
              onChange={previewCsvImport}
              ref={csvInputRef}
              type="file"
            />
            <button disabled={saving} onClick={save} type="button">{saving ? "Saving…" : "Save rankings"}</button>
          </div>
        ) : (
          <p className="ranking-local-notice">Editing is disabled here. Run the site locally with `RANKINGS_LOCAL_EDITING=true` to make database changes.</p>
        )}
      </section>

      {setupMessage ? <p className="trade-source-error">{setupMessage}</p> : null}
      {status ? <p aria-live="polite" className="ranking-save-status">{status}</p> : null}
      {warnings.length ? <p className="ranking-warning">{warnings.length} score-order conflict{warnings.length === 1 ? "" : "s"}. Review manual overrides.</p> : null}

      {importPreview ? (
        <CsvImportPreview
          onCancel={closeImportPreview}
          onConfirm={confirmCsvImport}
          preview={importPreview}
        />
      ) : null}

      <section className="ranking-tier-manager" aria-label="Ranking tiers">
        <header><h2>Tiers</h2>{editingEnabled ? <button onClick={addTier} type="button">Add tier</button> : null}</header>
        <div>
          {tiers.map((tier, index) => (
            <article key={tier.id}>
              <input aria-label={`${tier.name} name`} disabled={!editingEnabled} onChange={(event) => renameTier(tier.id, event.target.value)} value={tier.name} />
              <span>{tier.scoreHigh}–{tier.scoreLow}</span>
              {editingEnabled ? <><button aria-label={`Move ${tier.name} up`} disabled={index === 0} onClick={() => shiftTier(tier.id, -1)} type="button">↑</button><button aria-label={`Move ${tier.name} down`} disabled={index === tiers.length - 1} onClick={() => shiftTier(tier.id, 1)} type="button">↓</button></> : null}
            </article>
          ))}
        </div>
      </section>

      <section className="ranking-list-controls">
        <label><span>Search players</span><input onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Player name" type="search" value={query} /></label>
        <label><span>Position</span><select onChange={(event) => { setPosition(event.target.value as "ALL" | TradePosition); setPage(0); }} value={position}>{POSITIONS.map((value) => <option key={value} value={value}>{value === "ALL" ? "All positions" : value}</option>)}</select></label>
      </section>

      <section className="ranking-editor-list" aria-label="My player rankings">
        <header><span>Rank</span><span>Player</span><span>Tier</span><span>Custom score</span><span>Projection</span><span></span></header>
        {visibleRankings.map((row) => {
          const player = playerById.get(row.playerId);
          const projection = projectionRankings.find((candidate) => candidate.playerId === row.playerId)?.projectedValueScore ?? null;
          if (!player) return null;
          return (
            <article
              draggable={editingEnabled}
              key={row.playerId}
              onDragOver={(event) => event.preventDefault()}
              onDragStart={() => setDraggedPlayerId(row.playerId)}
              onDrop={() => { if (draggedPlayerId) move(draggedPlayerId, row.overallRank); setDraggedPlayerId(null); }}
            >
              <input aria-label={`${player.fullName} rank`} disabled={!editingEnabled} min="1" onChange={(event) => move(row.playerId, Number(event.target.value))} type="number" value={row.overallRank} />
              <div><PlayerPhoto playerId={player.playerId} playerName={player.fullName} /><span><strong>{player.fullName}</strong><small>{player.team ?? "FA"} · {player.position}</small></span></div>
              <select aria-label={`${player.fullName} tier`} disabled={!editingEnabled} onChange={(event) => updateTier(row.playerId, event.target.value)} value={row.tierId}>{tiers.map((tier) => <option key={tier.id} value={tier.id}>{tier.name}</option>)}</select>
              <div><input aria-label={`${player.fullName} custom score`} disabled={!editingEnabled} max="100" min="0" onChange={(event) => updateScore(row.playerId, event.target.value)} step="0.1" type="number" value={row.score} />{row.manualScoreOverride && editingEnabled ? <button onClick={() => resetAutomaticScore(row.playerId)} type="button">Auto</button> : <small>Auto</small>}</div>
              <span>{projection === null ? "Unavailable" : projection.toFixed(1)}</span>
              {editingEnabled ? <button aria-label={`Unrank ${player.fullName}`} onClick={() => removePlayer(row.playerId)} type="button">×</button> : null}
            </article>
          );
        })}
        {!visibleRankings.length ? <p>No ranked players match these filters.</p> : null}
      </section>

      {filteredRankings.length > PAGE_SIZE ? <nav aria-label="Rankings pages" className="ranking-pagination"><button disabled={page === 0} onClick={() => setPage((value) => value - 1)} type="button">Previous</button><span>Page {page + 1} of {Math.ceil(filteredRankings.length / PAGE_SIZE)}</span><button disabled={(page + 1) * PAGE_SIZE >= filteredRankings.length} onClick={() => setPage((value) => value + 1)} type="button">Next</button></nav> : null}

      <section className="ranking-unranked">
        <h2>Unranked players <span>{unranked.length}</span></h2>
        <p>Unranked players use projection-only value in the Trade Calculator.</p>
        <div>{unranked.slice(0, 100).map((player) => <article key={player.playerId}><PlayerPhoto playerId={player.playerId} playerName={player.fullName} /><span><strong>{player.fullName}</strong><small>{player.team ?? "FA"} · {player.position}</small></span>{editingEnabled ? <button onClick={() => addPlayer(player.playerId)} type="button">Add</button> : null}</article>)}</div>
        {unranked.length > 100 ? <p>Showing the first 100 matches. Refine the search to find another player.</p> : null}
      </section>
    </div>
  );
}
