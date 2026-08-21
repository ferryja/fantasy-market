import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DivisionPredictor } from "../app/components/division-predictor";
import { DEFAULT_DIVISION_PREDICTIONS } from "./standings-predictions";

describe("DivisionPredictor", () => {
  it("renders all eight divisions, all 32 teams, and accessible ranking controls", () => {
    const markup = renderToStaticMarkup(
      <DivisionPredictor
        initialPredictions={DEFAULT_DIVISION_PREDICTIONS}
        initialSharedAt={null}
      />,
    );

    expect(markup.match(/class="division-card"/g)).toHaveLength(8);
    expect(markup.match(/class="prediction-team"/g)).toHaveLength(32);
    expect(markup).toContain("AFC East");
    expect(markup).toContain("NFC West");
    expect(markup).toContain("Buffalo Bills");
    expect(markup).toContain("Seattle Seahawks");
    expect(markup).toContain('aria-label="Move Buffalo Bills down"');
    expect(markup).toContain('draggable="true"');
  });

  it("renders save, share, reset, and an incoming shared timestamp", () => {
    const markup = renderToStaticMarkup(
      <DivisionPredictor
        initialPredictions={DEFAULT_DIVISION_PREDICTIONS}
        initialSharedAt="2026-08-20T13:38:00.000Z"
      />,
    );

    expect(markup).toContain(">Save picks</button>");
    expect(markup).toContain(">Share picks</button>");
    expect(markup).toContain(">Reset board</button>");
    expect(markup).toContain("Shared Aug 20, 2026");
    expect(markup).toContain("UTC");
  });
});
