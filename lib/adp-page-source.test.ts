import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("ADP page source selection", () => {
  it("wires provider and scoring parameters into source-aware UI copy", () => {
    const page = readFileSync(resolve(process.cwd(), "app/page.tsx"), "utf8");

    expect(page).toContain("provider?: string | string[]");
    expect(page).toContain("resolveAdpView(params.provider, params.format)");
    expect(page).toContain("<AdpNavigation view={view} />");
    expect(page).toContain("{view.providerLabel} {view.label} rankings");
    expect(page).toContain("Source: {view.attribution}");
    expect(page).not.toContain("Source: Sleeper {view.label}");
  });
});
