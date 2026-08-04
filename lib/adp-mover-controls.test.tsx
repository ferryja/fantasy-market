import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdpMoverControls } from "../app/components/adp-mover-controls";
import { resolveAdpView } from "./adp-view";

describe("AdpMoverControls", () => {
  it("renders normal, risers, and fallers tabs plus every time window for the selected platform", () => {
    const markup = renderToStaticMarkup(
      <AdpMoverControls
        mode="risers"
        view={resolveAdpView("underdog", "half_ppr")}
        window="7d"
      />,
    );

    expect(markup).toContain('aria-label="ADP board view"');
    expect(markup).toContain("ADP Rankings");
    expect(markup).toContain("Biggest Risers");
    expect(markup).toContain("Biggest Fallers");
    expect(markup).toContain(
      'href="/?provider=underdog&amp;format=half_ppr"',
    );
    expect(markup).toContain(
      'href="/?provider=underdog&amp;format=half_ppr&amp;mode=risers&amp;window=24h"',
    );
    expect(markup).toContain(
      'href="/?provider=underdog&amp;format=half_ppr&amp;mode=risers&amp;window=1m"',
    );
    expect(markup).toContain("24 hours");
    expect(markup).toContain("3 days");
    expect(markup).toContain("7 days");
    expect(markup).toContain("1 month");
    expect(markup).toContain('aria-current="page"');
  });
});
