import { PlayerPhoto } from "./player-photo";
import type { DraftBoardRound, LeagueSize } from "../../lib/draft-board";

interface DraftPlayer {
  adp: number;
  fullName: string;
  playerId: string;
  sleeperPlayerId?: string | null;
  position: string;
  team: string | null;
}

const supportedPositions = new Set(["QB", "RB", "WR", "TE"]);

function cardClass(position: string) {
  return supportedPositions.has(position)
    ? `draft-player-card draft-card-${position.toLowerCase()}`
    : "draft-player-card";
}

export function DraftBoardGrid({
  leagueSize,
  rounds,
}: {
  leagueSize: LeagueSize;
  rounds: Array<DraftBoardRound<DraftPlayer>>;
}) {
  const slots = Array.from({ length: leagueSize }, (_, index) => index + 1);

  return (
    <div className="draft-board-scroll">
      <table
        className={`draft-board-table${leagueSize === 12 ? " draft-board-table-fit" : ""}`}
      >
        <caption className="sr-only">
          Snake draft board with one column per draft slot and one row per round
        </caption>
        <thead>
          <tr>
            <th className="draft-round-corner" scope="col">Round</th>
            {slots.map((slot) => (
              <th scope="col" key={slot}>
                <span>Draft Slot</span>
                <strong>{slot}</strong>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rounds.map((round) => {
            const pickBySlot = new Map(
              round.picks.map((pick) => [pick.draftSlot, pick]),
            );
            const directionLabel = round.direction === "right" ? "left to right" : "right to left";
            return (
              <tr key={round.round}>
                <th
                  aria-label={`Round ${round.round}, ${directionLabel}`}
                  className={`draft-round-label direction-${round.direction}`}
                  scope="row"
                >
                  <span>R{round.round}</span>
                  <b aria-hidden="true">{round.direction === "right" ? "→" : "←"}</b>
                </th>
                {slots.map((slot) => {
                  const pick = pickBySlot.get(slot);
                  return (
                    <td key={slot}>
                      {pick ? (
                        <article className={cardClass(pick.player.position)}>
                          <span className="draft-pick-label">{pick.label}</span>
                          <strong>{pick.player.fullName}</strong>
                          <span className="draft-player-meta">
                            {pick.player.position} · {pick.player.team ?? "Team unavailable"}
                          </span>
                          <span aria-hidden="true" className="draft-card-direction">
                            {round.direction === "right" ? "→" : "←"}
                          </span>
                          <PlayerPhoto
                            playerId={pick.player.sleeperPlayerId ?? null}
                            playerName={pick.player.fullName}
                          />
                        </article>
                      ) : (
                        <span aria-hidden="true" className="draft-empty-slot" />
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
