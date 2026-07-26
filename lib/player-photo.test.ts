import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

describe("PlayerPhoto", () => {
  it("renders the compact avatar through the Next.js image optimizer", () => {
    const component = readFileSync(
      resolve(process.cwd(), "app/components/player-photo.tsx"),
      "utf8",
    );

    expect(component).toContain('"h-11 w-11');
    expect(component).toContain("height={44}");
    expect(component).toContain('sizes="44px"');
    expect(component).toContain("width={44}");
    expect(component).not.toContain("unoptimized");
  });
});
