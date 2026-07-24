import { describe, expect, it } from "vitest";

import {
  getPlayerInitials,
  getSleeperPlayerPhotoUrl,
} from "./player-photo";

describe("getSleeperPlayerPhotoUrl", () => {
  it("builds the Sleeper CDN URL from a stored player id", () => {
    expect(getSleeperPlayerPhotoUrl("9493")).toBe(
      "https://sleepercdn.com/content/nfl/players/9493.jpg",
    );
  });

  it("trims and safely encodes the player id", () => {
    expect(getSleeperPlayerPhotoUrl(" rookie/1 ")).toBe(
      "https://sleepercdn.com/content/nfl/players/rookie%2F1.jpg",
    );
  });

  it("rejects an empty player id", () => {
    expect(() => getSleeperPlayerPhotoUrl("   ")).toThrow(
      "Sleeper player id is required",
    );
  });
});

describe("getPlayerInitials", () => {
  it("uses the first and last name initials for the photo fallback", () => {
    expect(getPlayerInitials("Ja'Marr Chase")).toBe("JC");
  });
});
