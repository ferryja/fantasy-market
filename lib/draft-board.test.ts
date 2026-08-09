import { describe, expect, it } from "vitest";

import { buildDraftBoard, resolveLeagueSize } from "./draft-board";

const players = Array.from({ length: 23 }, (_, index) => ({
  adp: 23 - index,
  fullName: `Player ${23 - index}`,
  playerId: `player-${23 - index}`,
  position: index % 2 === 0 ? "RB" : "WR",
  team: "DET",
}));

describe("resolveLeagueSize", () => {
  it("accepts supported league sizes and defaults invalid input to 12", () => {
    expect(resolveLeagueSize("8")).toBe(8);
    expect(resolveLeagueSize(["14", "10"])).toBe(14);
    expect(resolveLeagueSize("9")).toBe(12);
    expect(resolveLeagueSize(undefined)).toBe(12);
  });
});

describe("buildDraftBoard", () => {
  it("places ADP-ranked players into alternating snake-draft slots", () => {
    const board = buildDraftBoard(players, 10);

    expect(board).toHaveLength(3);
    expect(board[0].direction).toBe("right");
    expect(board[0].picks.map((pick) => [pick.player.fullName, pick.label, pick.draftSlot])).toEqual([
      ["Player 1", "1.1", 1],
      ["Player 2", "1.2", 2],
      ["Player 3", "1.3", 3],
      ["Player 4", "1.4", 4],
      ["Player 5", "1.5", 5],
      ["Player 6", "1.6", 6],
      ["Player 7", "1.7", 7],
      ["Player 8", "1.8", 8],
      ["Player 9", "1.9", 9],
      ["Player 10", "1.10", 10],
    ]);
    expect(board[1].direction).toBe("left");
    expect(board[1].picks[0]).toMatchObject({ label: "2.1", draftSlot: 10 });
    expect(board[1].picks[9]).toMatchObject({ label: "2.10", draftSlot: 1 });
    expect(board[2].direction).toBe("right");
    expect(board[2].picks.map((pick) => [pick.label, pick.draftSlot])).toEqual([
      ["3.1", 1],
      ["3.2", 2],
      ["3.3", 3],
    ]);
  });

  it("does not mutate the incoming ADP rows or add placeholder players", () => {
    const originalOrder = players.map((player) => player.playerId);
    const board = buildDraftBoard(players, 8);

    expect(players.map((player) => player.playerId)).toEqual(originalOrder);
    expect(board.flatMap((round) => round.picks)).toHaveLength(players.length);
  });
});
