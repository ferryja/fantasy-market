import Link from "next/link";
import { Fragment } from "react";

import { PlayerGameLog } from "./player-game-log";
import { WeeklyProductionChart } from "./weekly-production-chart";
import { getSeasonStatColor, getSeasonStatLabel } from "../../lib/season-stat-color";
import type {
  PlayerGameStat,
  PlayerSeasonStat,
  StatsSortDirection,
  StatsSortKey,
} from "@/lib/player-stats";

interface SortColumn {
  key: StatsSortKey;
  label: string;
}

const sortColumns: SortColumn[] = [
  { key: "fantasyPointsPprPerGame", label: "PPR/G" },
  { key: "games", label: "G" },
  { key: "offenseSnapPct", label: "Snap %" },
  { key: "carryShare", label: "Carry share" },
  { key: "carries", label: "Car" },
  { key: "rushingYards", label: "Rush yds" },
  { key: "yardsPerCarry", label: "YPC" },
  { key: "targets", label: "Tgt" },
  { key: "receptions", label: "Rec" },
  { key: "receivingYards", label: "Rec yds" },
  { key: "redZoneCarries", label: "RZ car" },
  { key: "redZoneTargets", label: "RZ tgt" },
  { key: "passingYards", label: "Pass yds" },
  { key: "passingTds", label: "Pass TD" },
  { key: "rushingTds", label: "Rush TD" },
  { key: "receivingTds", label: "Rec TD" },
  { key: "fantasyPointsPpr", label: "PPR" },
];

function sortDirection(
  column: StatsSortKey,
  current: StatsSortKey,
  direction: StatsSortDirection,
): StatsSortDirection {
  return current === column && direction === "desc" ? "asc" : "desc";
}

function value(row: PlayerSeasonStat, key: StatsSortKey): string {
  const result = row[key];
  if (result === null) return "—";
  if (key === "offenseSnapPct" || key === "carryShare") {
    return `${(Number(result) * 100).toFixed(1)}%`;
  }
  if (
    key === "fantasyPointsPpr" ||
    key === "fantasyPointsPprPerGame" ||
    key === "yardsPerCarry"
  ) {
    return Number(result).toFixed(1);
  }
  return String(result);
}

export function StatsTable({
  rows,
  sort,
  direction,
  searchQuery,
  selectedPlayerId,
  selectedGameLog = [],
  selectedByeWeek = null,
}: {
  rows: PlayerSeasonStat[];
  sort: StatsSortKey;
  direction: StatsSortDirection;
  searchQuery?: string;
  selectedPlayerId?: string;
  selectedGameLog?: PlayerGameStat[];
  selectedByeWeek?: number | null;
}) {
  const searchSuffix = searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : "";
  return (
    <div className="table-scroll stats-table-scroll">
      <table className="stats-table season-stats-table">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Pos</th>
            <th scope="col">Team</th>
            {sortColumns.map((column) => {
              const nextDirection = sortDirection(column.key, sort, direction);
              const active = column.key === sort;
              return (
                <th aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : undefined} key={column.key} scope="col">
                  <Link
                    className={`stats-sort-link${active ? " active" : ""}`}
                    href={`/stats?sort=${column.key}&dir=${nextDirection}${searchSuffix}`}
                    scroll={false}
                  >
                    {column.label}
                    {active ? <span aria-hidden="true">{direction === "asc" ? " ↑" : " ↓"}</span> : null}
                  </Link>
                </th>
              );
            })}
            <th scope="col" title="Routes run are unavailable from the selected nflverse sources">
              YPRR
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isSelected = row.playerId === selectedPlayerId;
            return (
              <Fragment key={row.playerId}>
                <tr>
                  <th scope="row">
                    <span className="stats-player-name">{row.fullName}</span>
                    <Link
                      aria-expanded={isSelected}
                      className="trend-link"
                      href={`/stats?sort=${sort}&dir=${direction}${searchSuffix}&player=${encodeURIComponent(row.playerId)}`}
                      scroll={false}
                    >
                      {isSelected ? "Game Log Open" : "View Game Log"}
                    </Link>
                  </th>
                  <td>
                    <span className={`position-badge position-${row.position.toLowerCase()}`}>
                      {row.position}{row.positionSeasonRank}
                    </span>
                  </td>
                  <td className="team-cell">{row.recentTeam ?? "FA"}</td>
                  {sortColumns.map((column) => {
                    const label = getSeasonStatLabel(row, column.key);
                    return (
                      <td className="numeric" key={column.key}>
                        <span
                          className={label === "not graded" ? "stat-value" : "stat-grade"}
                          style={getSeasonStatColor(row, column.key)}
                          title={label === "not graded" ? undefined : `${label}; position-aware season rate`}
                        >
                          {value(row, column.key)}
                        </span>
                      </td>
                    );
                  })}
                  <td className="numeric">—</td>
                </tr>
                {isSelected ? (
                  <tr className="inline-game-log-row">
                    <td colSpan={sortColumns.length + 4}>
                      <div className="game-log-close-row">
                        <Link
                          href={`/stats?sort=${sort}&dir=${direction}${searchSuffix}`}
                          scroll={false}
                        >
                          Close game log
                        </Link>
                      </div>
                      <WeeklyProductionChart
                        byeWeek={selectedByeWeek}
                        games={selectedGameLog}
                        playerName={row.fullName}
                        position={row.position}
                        sleeperPlayerId={row.sleeperPlayerId}
                        team={row.recentTeam}
                      />
                      <PlayerGameLog
                        games={selectedGameLog}
                        playerName={row.fullName}
                      />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
