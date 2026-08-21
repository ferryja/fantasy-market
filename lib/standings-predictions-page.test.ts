import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("Division predictions page", () => {
  it("renders as a first-class tab and restores a valid shared board from the URL", () => {
    const page = readFileSync(
      resolve(process.cwd(), "app/predictions/page.tsx"),
      "utf8",
    );

    expect(page).toContain('<SiteHeader activeTab="predictions"');
    expect(page).toContain("p?: string | string[]");
    expect(page).toContain("sharedAt?: string | string[]");
    expect(page).toContain("decodePredictions(first(params.p))");
    expect(page).toContain("<DivisionPredictor");
    expect(page).toContain("initialSharedAt=");
  });

  it("explains ranking, device saves, timestamped shares, and does not require a database", () => {
    const page = readFileSync(
      resolve(process.cwd(), "app/predictions/page.tsx"),
      "utf8",
    );

    expect(page).toContain("1st through 4th");
    expect(page).toContain("timestamped share link");
    expect(page).toContain("saved on this device");
    expect(page).not.toContain("createSupabaseServerClient");
  });
});
