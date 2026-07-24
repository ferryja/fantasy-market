import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdpTrendChart } from "../app/components/adp-trend-chart";
import { buildTrendChart } from "./adp-trend";

const points = [
  { adp: 28, snapshotAt: "2026-07-29T10:00:00.000Z" },
  { adp: 24, snapshotAt: "2026-08-02T10:00:00.000Z" },
  { adp: 31, snapshotAt: "2026-08-07T10:00:00.000Z" },
];

describe("buildTrendChart", () => {
  it("places lower, better ADP values higher on the chart", () => {
    const chart = buildTrendChart(points, { width: 800, height: 280 });
    const adp24 = chart.points.find((point) => point.adp === 24);
    const adp31 = chart.points.find((point) => point.adp === 31);

    expect(adp24?.y).toBeLessThan(adp31?.y ?? 0);
    expect(chart.yMinimum).toBe(24);
    expect(chart.yMaximum).toBe(31);
  });

  it("handles a single snapshot without invalid coordinates", () => {
    const chart = buildTrendChart([points[0]], { width: 800, height: 280 });

    expect(chart.points).toHaveLength(1);
    expect(Number.isFinite(chart.points[0].x)).toBe(true);
    expect(Number.isFinite(chart.points[0].y)).toBe(true);
  });
});

describe("AdpTrendChart", () => {
  it("renders real snapshot dates with an explicit inverted-axis explanation", () => {
    const markup = renderToStaticMarkup(
      <AdpTrendChart
        platformLabel="Sleeper Half-PPR"
        playerName="Bijan Robinson"
        points={points}
      />,
    );

    expect(markup).toContain("Bijan Robinson ADP trend");
    expect(markup).toContain("Lower ADP is better and appears higher");
    expect(markup).toContain("Jul 29");
    expect(markup).toContain("Aug 2");
    expect(markup).toContain("Aug 7");
    expect(markup).toContain("Earlier / better");
    expect(markup).toContain("Later / worse");
    expect(markup).toContain("polyline");
  });

  it("shows an informative empty state", () => {
    const markup = renderToStaticMarkup(
      <AdpTrendChart
        platformLabel="ESPN PPR"
        playerName="Bijan Robinson"
        points={[]}
      />,
    );

    expect(markup).toContain("No historical snapshots yet");
  });
});
