import Image from "next/image";
import type { CSSProperties } from "react";

import { getPlayerInitials, getSleeperPlayerPhotoUrl } from "../../lib/player-photo";
import type { FantasyPosition, PlayerGameStat } from "@/lib/player-stats";

const REGULAR_SEASON_WEEKS = 18;
const HIGH_OUTPUT_THRESHOLD = 20;

function formatPoints(points: number) {
  return points.toFixed(1);
}

export function WeeklyProductionChart({
  byeWeek,
  games,
  playerName,
  position,
  sleeperPlayerId,
  team,
}: {
  byeWeek?: number | null;
  games: PlayerGameStat[];
  playerName: string;
  position: FantasyPosition;
  sleeperPlayerId?: string | null;
  team: string | null;
}) {
  const gameByWeek = new Map(games.map((game) => [game.week, game]));
  const recordedGames = games.filter((game) => Number.isFinite(game.fantasyPointsPpr));
  const seasonAverage =
    recordedGames.length === 0
      ? 0
      : recordedGames.reduce(
          (total, game) => total + game.fantasyPointsPpr,
          0,
        ) / recordedGames.length;
  const bestGame = recordedGames.reduce<PlayerGameStat | null>(
    (best, game) =>
      best === null || game.fantasyPointsPpr > best.fantasyPointsPpr
        ? game
        : best,
    null,
  );
  const highOutputWeeks = recordedGames.filter(
    (game) => game.fantasyPointsPpr >= HIGH_OUTPUT_THRESHOLD,
  ).length;
  const chartMaximum = Math.max(
    30,
    Math.ceil((bestGame?.fantasyPointsPpr ?? 0) / 5) * 5,
  );

  return (
    <section
      aria-label={`${playerName} 2025 weekly PPR production`}
      className="weekly-production-chart"
    >
      <aside className="weekly-production-player-panel">
        <div className="weekly-production-brand">
          <span>FIQ</span>
          <strong>Fantasy IQ</strong>
        </div>
        <div className="weekly-production-photo-frame">
          {sleeperPlayerId ? (
            <Image
              alt={`${playerName} headshot`}
              className="weekly-production-player-photo"
              height={360}
              src={getSleeperPlayerPhotoUrl(sleeperPlayerId)}
              unoptimized
              width={460}
            />
          ) : (
            <span
              aria-label={`${playerName} photo unavailable`}
              className="weekly-production-player-fallback"
              role="img"
            >
              {getPlayerInitials(playerName)}
            </span>
          )}
        </div>
        <div className="weekly-production-player-identity">
          <span>{team ?? "FA"}</span>
          <b>{position}</b>
        </div>
      </aside>

      <div className="weekly-production-chart-content">
        <div className="weekly-production-heading">
          <div>
            <span className="page-kicker">2025 weekly spotlight</span>
            <h3>{playerName}</h3>
            <p>Week-by-Week PPR Production</p>
          </div>
          <dl className="weekly-production-summary">
            <div>
              <dt>Season average</dt>
              <dd>{formatPoints(seasonAverage)}</dd>
            </div>
            <div>
              <dt>Best week</dt>
              <dd>
                {bestGame
                  ? `${formatPoints(bestGame.fantasyPointsPpr)} · W${bestGame.week}`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>20+ point weeks</dt>
              <dd>{highOutputWeeks}</dd>
            </div>
          </dl>
        </div>

        <div className="weekly-production-scroll">
          <div className="weekly-production-plot">
            <div
              aria-hidden="true"
              className="weekly-production-average-line"
              style={{ bottom: `${(seasonAverage / chartMaximum) * 100}%` }}
            >
              <span>AVG {formatPoints(seasonAverage)}</span>
            </div>
            {Array.from({ length: REGULAR_SEASON_WEEKS }, (_, index) => {
              const week = index + 1;
              const game = gameByWeek.get(week);
              const points = game?.fantasyPointsPpr;
              const hasGame = points !== undefined;
              const isBye = !hasGame && week === byeWeek;
              const aboveAverage = hasGame && points >= seasonAverage;
              const height = hasGame ? Math.max((points / chartMaximum) * 100, 2) : 0;
              const style = { "--bar-height": `${height}%` } as CSSProperties;

              return (
                <div
                  aria-label={
                    hasGame
                      ? `Week ${week}: ${formatPoints(points)} PPR points`
                      : isBye
                        ? `Week ${week}: bye week`
                        : `Week ${week}: no recorded game`
                  }
                  className="weekly-production-week"
                  key={week}
                >
                  <span className="weekly-production-value">
                    {hasGame ? formatPoints(points) : isBye ? "BYE" : "—"}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`weekly-production-bar${
                      hasGame
                        ? aboveAverage
                          ? " above-average"
                          : " below-average"
                        : isBye
                        ? " bye"
                        : " no-game"
                    }`}
                    style={style}
                  />
                  <span className="weekly-production-week-label">W{week}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="weekly-production-legend" aria-hidden="true">
          <span><i className="above-average" /> At/above average</span>
          <span><i className="below-average" /> Below average</span>
          <span><i className="bye" /> Bye week</span>
          <span><i className="no-game" /> Inactive / no recorded game</span>
        </div>
      </div>
    </section>
  );
}
