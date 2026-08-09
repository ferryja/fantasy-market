import Link from "next/link";

import { LEAGUE_SIZES, type LeagueSize } from "../../lib/draft-board";
import {
  isScoringFormatAvailable,
  type AdpProvider,
  type AdpScoringFormat,
  type AdpView,
} from "../../lib/adp-view";

const providers: Array<{ provider: AdpProvider; label: string }> = [
  { provider: "sleeper", label: "Sleeper" },
  { provider: "espn", label: "ESPN" },
  { provider: "underdog", label: "Underdog" },
];

const scoringFormats: Array<{ scoringFormat: AdpScoringFormat; label: string }> = [
  { scoringFormat: "half_ppr", label: "Half-PPR" },
  { scoringFormat: "ppr", label: "PPR" },
];

function boardHref(
  provider: AdpProvider,
  scoringFormat: AdpScoringFormat,
  leagueSize: LeagueSize,
) {
  const supportedFormat =
    provider === "espn"
      ? "ppr"
      : provider === "underdog"
        ? "half_ppr"
        : scoringFormat;
  return `/draft-boards?provider=${provider}&format=${supportedFormat}&teams=${leagueSize}`;
}

export function DraftBoardControls({
  leagueSize,
  view,
}: {
  leagueSize: LeagueSize;
  view: AdpView;
}) {
  return (
    <div className="draft-board-controls">
      <nav aria-label="League size" className="control-group">
        <span className="control-label">League size</span>
        <span className="segmented-controls">
          {LEAGUE_SIZES.map((size) => (
            <Link
              aria-current={size === leagueSize ? "true" : undefined}
              className={`control-pill ${size === leagueSize ? "active" : ""}`}
              href={boardHref(view.provider, view.scoringFormat, size)}
              key={size}
            >
              {size} Teams
            </Link>
          ))}
        </span>
      </nav>

      <nav aria-label="Draft board ADP provider" className="control-group">
        <span className="control-label">ADP platform</span>
        <span className="segmented-controls">
          {providers.map((option) => {
            const selected = option.provider === view.provider;
            return (
              <Link
                aria-current={selected ? "true" : undefined}
                className={`control-pill ${selected ? "active" : ""}`}
                href={boardHref(option.provider, view.scoringFormat, leagueSize)}
                key={option.provider}
              >
                {option.label}
              </Link>
            );
          })}
        </span>
      </nav>

      <nav aria-label="Draft board scoring format" className="control-group">
        <span className="control-label">Scoring</span>
        <span className="segmented-controls">
          {scoringFormats.map((option) => {
            const available = isScoringFormatAvailable(view.provider, option.scoringFormat);
            const selected = option.scoringFormat === view.scoringFormat;
            if (!available) {
              return (
                <span
                  aria-disabled="true"
                  className="control-pill disabled"
                  key={option.scoringFormat}
                  title={`${option.label} is not available from ${view.providerLabel}`}
                >
                  {option.label}
                </span>
              );
            }
            return (
              <Link
                aria-current={selected ? "true" : undefined}
                className={`control-pill ${selected ? "active" : ""}`}
                href={boardHref(view.provider, option.scoringFormat, leagueSize)}
                key={option.scoringFormat}
              >
                {option.label}
              </Link>
            );
          })}
        </span>
      </nav>
    </div>
  );
}
