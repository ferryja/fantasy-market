import Link from "next/link";

import {
  ADP_MOVER_WINDOWS,
  type AdpMoverMode,
  type AdpMoverWindow,
} from "../../lib/adp-movers";
import type { AdpView } from "../../lib/adp-view";

function baseHref(view: AdpView) {
  return `/?provider=${view.provider}&format=${view.scoringFormat}`;
}

function moverHref(
  view: AdpView,
  mode: Exclude<AdpMoverMode, "normal">,
  window: AdpMoverWindow,
) {
  return `${baseHref(view)}&mode=${mode}&window=${window}`;
}

export function AdpMoverControls({
  mode,
  view,
  window,
}: {
  mode: AdpMoverMode;
  view: AdpView;
  window: AdpMoverWindow;
}) {
  return (
    <div className="mover-controls">
      <nav aria-label="ADP board view" className="mover-tabs">
        <Link
          aria-current={mode === "normal" ? "page" : undefined}
          className={`mover-tab ${mode === "normal" ? "active" : ""}`}
          href={baseHref(view)}
        >
          ADP Rankings
        </Link>
        <Link
          aria-current={mode === "risers" ? "page" : undefined}
          className={`mover-tab ${mode === "risers" ? "active riser" : ""}`}
          href={moverHref(view, "risers", window)}
        >
          Biggest Risers
        </Link>
        <Link
          aria-current={mode === "fallers" ? "page" : undefined}
          className={`mover-tab ${mode === "fallers" ? "active faller" : ""}`}
          href={moverHref(view, "fallers", window)}
        >
          Biggest Fallers
        </Link>
      </nav>

      {mode !== "normal" ? (
        <nav aria-label="ADP change time window" className="mover-windows">
          <span>Time window</span>
          {ADP_MOVER_WINDOWS.map((option) => (
            <Link
              aria-current={window === option.value ? "page" : undefined}
              className={`mover-window ${window === option.value ? "active" : ""}`}
              href={moverHref(view, mode, option.value)}
              key={option.value}
            >
              {option.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
