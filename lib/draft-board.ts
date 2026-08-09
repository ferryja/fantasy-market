export const LEAGUE_SIZES = [8, 10, 12, 14, 16] as const;

export type LeagueSize = (typeof LEAGUE_SIZES)[number];
export type DraftDirection = "left" | "right";

interface RankedPlayer {
  adp: number;
}

export interface DraftBoardPick<T extends RankedPlayer> {
  player: T;
  overallPick: number;
  round: number;
  roundPick: number;
  draftSlot: number;
  label: string;
}

export interface DraftBoardRound<T extends RankedPlayer> {
  round: number;
  direction: DraftDirection;
  picks: Array<DraftBoardPick<T>>;
}

export function resolveLeagueSize(
  value: string | string[] | undefined,
): LeagueSize {
  const selected = Number(Array.isArray(value) ? value[0] : value);
  return LEAGUE_SIZES.includes(selected as LeagueSize)
    ? (selected as LeagueSize)
    : 12;
}

export function buildDraftBoard<T extends RankedPlayer>(
  players: readonly T[],
  leagueSize: LeagueSize,
): Array<DraftBoardRound<T>> {
  const rankedPlayers = players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => a.player.adp - b.player.adp || a.index - b.index);
  const rounds: Array<DraftBoardRound<T>> = [];

  rankedPlayers.forEach(({ player }, index) => {
    const overallPick = index + 1;
    const round = Math.floor(index / leagueSize) + 1;
    const roundPick = (index % leagueSize) + 1;
    const direction: DraftDirection = round % 2 === 1 ? "right" : "left";
    const draftSlot = direction === "right" ? roundPick : leagueSize - roundPick + 1;
    const draftRound = rounds[round - 1] ?? {
      round,
      direction,
      picks: [],
    };

    draftRound.picks.push({
      player,
      overallPick,
      round,
      roundPick,
      draftSlot,
      label: `${round}.${roundPick}`,
    });
    rounds[round - 1] = draftRound;
  });

  return rounds;
}
