import { getSeasonStatColor, getSeasonStatLabel } from "../../lib/season-stat-color";
import type { PlayerGameStat, StatsSortKey } from "@/lib/player-stats";

function number(value: number | null, digits = 0) {
  return value === null ? "—" : value.toFixed(digits);
}

function percent(value: number | null) {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function graded(game: PlayerGameStat, key: StatsSortKey, display: string | number) {
  const label = getSeasonStatLabel(game, key);
  return (
    <span
      className={label === "not graded" ? "stat-value" : "stat-grade"}
      style={getSeasonStatColor(game, key)}
      title={label === "not graded" ? undefined : `${label}; position-aware weekly rate`}
    >
      {display}
    </span>
  );
}

export function PlayerGameLog({
  playerName,
  games,
}: {
  playerName: string;
  games: PlayerGameStat[];
}) {
  return (
    <section aria-label={`${playerName} 2025 game log`} className="game-log-panel">
      <div className="game-log-heading">
        <div>
          <span className="page-kicker">Production file</span>
          <h3>{playerName} · 2025 Game Log</h3>
        </div>
        <span className="game-log-note">YPRR unavailable from nflverse</span>
      </div>
      {games.length === 0 ? (
        <p className="empty-state">No 2025 regular-season game rows are available.</p>
      ) : (
        <div className="table-scroll game-log-scroll">
          <table className="stats-table game-log-table">
            <thead>
              <tr>
                <th scope="col">Week</th>
                <th scope="col">Opp</th>
                <th scope="col">Rank</th>
                <th scope="col">Snap %</th>
                <th scope="col">Carry share</th>
                <th scope="col">Car</th>
                <th scope="col">Rush yds</th>
                <th scope="col">YPC</th>
                <th scope="col">Tgt</th>
                <th scope="col">Rec</th>
                <th scope="col">Rec yds</th>
                <th scope="col">RZ car</th>
                <th scope="col">RZ tgt</th>
                <th scope="col">Pass yds</th>
                <th scope="col">Pass TD</th>
                <th scope="col">Rush TD</th>
                <th scope="col">Rec TD</th>
                <th scope="col">PPR</th>
                <th scope="col">YPRR</th>
              </tr>
            </thead>
            <tbody>
              {games.map((game) => (
                <tr key={game.gameId}>
                  <th scope="row">Week {game.week}</th>
                  <td>{game.opponent}</td>
                  <td>{`${game.position}${game.positionWeekRank}`}</td>
                  <td>{graded(game, "offenseSnapPct", percent(game.offenseSnapPct))}</td>
                  <td>{graded(game, "carryShare", percent(game.carryShare))}</td>
                  <td>{game.carries}</td>
                  <td>{game.rushingYards}</td>
                  <td>{graded(game, "yardsPerCarry", number(game.yardsPerCarry, 1))}</td>
                  <td>{graded(game, "targets", game.targets)}</td>
                  <td>{game.receptions}</td>
                  <td>{game.receivingYards}</td>
                  <td>{game.redZoneCarries}</td>
                  <td>{game.redZoneTargets}</td>
                  <td>{game.passingYards}</td>
                  <td>{game.passingTds}</td>
                  <td>{game.rushingTds}</td>
                  <td>{game.receivingTds}</td>
                  <td>{graded(game, "fantasyPointsPpr", game.fantasyPointsPpr.toFixed(1))}</td>
                  <td>{number(game.yardsPerRouteRun, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
