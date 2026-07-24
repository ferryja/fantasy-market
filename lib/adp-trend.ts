import type { PlayerAdpHistoryPoint } from "./supabase";

export interface TrendChartPoint extends PlayerAdpHistoryPoint {
  x: number;
  y: number;
}

export interface TrendChartLayout {
  points: TrendChartPoint[];
  yMinimum: number;
  yMaximum: number;
  plot: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
}

export function buildTrendChart(
  points: PlayerAdpHistoryPoint[],
  { width, height }: { width: number; height: number },
): TrendChartLayout {
  const plot = {
    left: 58,
    right: width - 24,
    top: 28,
    bottom: height - 54,
  };
  const adpValues = points.map((point) => point.adp);
  const yMinimum = adpValues.length ? Math.min(...adpValues) : 0;
  const yMaximum = adpValues.length ? Math.max(...adpValues) : 0;
  const yRange = yMaximum - yMinimum;
  const plotWidth = plot.right - plot.left;
  const plotHeight = plot.bottom - plot.top;

  return {
    points: points.map((point, index) => ({
      ...point,
      x:
        points.length === 1
          ? plot.left + plotWidth / 2
          : plot.left + (index / (points.length - 1)) * plotWidth,
      // Intentionally inverted: lower (better) ADP maps to a smaller SVG y.
      y:
        yRange === 0
          ? plot.top + plotHeight / 2
          : plot.top + ((point.adp - yMinimum) / yRange) * plotHeight,
    })),
    yMinimum,
    yMaximum,
    plot,
  };
}
