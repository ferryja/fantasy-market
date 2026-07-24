import type { PlayerAdpHistoryPoint } from "../../lib/supabase";
import { buildTrendChart } from "../../lib/adp-trend";

const width = 800;
const height = 280;

function formatSnapshotDate(snapshotAt: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(snapshotAt));
}

export function AdpTrendChart({
  playerName,
  platformLabel,
  points,
}: {
  playerName: string;
  platformLabel: string;
  points: PlayerAdpHistoryPoint[];
}) {
  if (points.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
        <h3 className="font-semibold">No historical snapshots yet</h3>
        <p className="mt-1 text-sm text-slate-600">
          A trend will appear after this player has snapshots on {platformLabel}.
        </p>
      </div>
    );
  }

  const chart = buildTrendChart(points, { width, height });
  const polyline = chart.points.map((point) => `${point.x},${point.y}`).join(" ");
  const labelStep = Math.max(1, Math.ceil(points.length / 6));
  const labeledPoints = chart.points.filter(
    (_, index) => index % labelStep === 0 || index === chart.points.length - 1,
  );

  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="font-bold">{playerName} ADP trend</h3>
          <p className="text-sm text-slate-600">{platformLabel} · {points.length} snapshots</p>
        </div>
        <p className="text-xs font-semibold text-indigo-700">
          Lower ADP is better and appears higher ↑
        </p>
      </div>
      <svg
        aria-label={`${playerName} ADP history on ${platformLabel}. Lower ADP values appear higher.`}
        className="h-auto w-full"
        role="img"
        viewBox={`0 0 ${width} ${height}`}
      >
        <title>{`${playerName} ADP trend`}</title>
        <line
          stroke="#cbd5e1"
          x1={chart.plot.left}
          x2={chart.plot.right}
          y1={chart.plot.top}
          y2={chart.plot.top}
        />
        <line
          stroke="#cbd5e1"
          x1={chart.plot.left}
          x2={chart.plot.right}
          y1={chart.plot.bottom}
          y2={chart.plot.bottom}
        />
        <text fill="#475569" fontSize="12" textAnchor="end" x={chart.plot.left - 9} y={chart.plot.top + 4}>
          {chart.yMinimum.toFixed(1)}
        </text>
        <text fill="#475569" fontSize="12" textAnchor="end" x={chart.plot.left - 9} y={chart.plot.bottom + 4}>
          {chart.yMaximum.toFixed(1)}
        </text>
        <text fill="#047857" fontSize="11" fontWeight="700" x={chart.plot.left} y={14}>
          Earlier / better
        </text>
        <text fill="#be123c" fontSize="11" fontWeight="700" x={chart.plot.left} y={height - 8}>
          Later / worse
        </text>
        {chart.points.length > 1 ? (
          <polyline
            fill="none"
            points={polyline}
            stroke="#4f46e5"
            strokeLinejoin="round"
            strokeWidth="3"
          />
        ) : null}
        {chart.points.map((point) => (
          <circle fill="#4f46e5" key={point.snapshotAt} r="4" cx={point.x} cy={point.y}>
            <title>{`${formatSnapshotDate(point.snapshotAt)}: ADP ${point.adp.toFixed(1)}`}</title>
          </circle>
        ))}
        {labeledPoints.map((point) => (
          <text
            fill="#64748b"
            fontSize="11"
            key={`label-${point.snapshotAt}`}
            textAnchor="middle"
            x={point.x}
            y={chart.plot.bottom + 23}
          >
            {formatSnapshotDate(point.snapshotAt)}
          </text>
        ))}
      </svg>
      <figcaption className="sr-only">
        ADP is plotted on an inverted vertical axis: smaller draft positions are shown higher
        because being drafted earlier is better.
      </figcaption>
    </figure>
  );
}
