import type { Metadata } from "next";

import { DivisionPredictor } from "@/app/components/division-predictor";
import { SiteHeader } from "@/app/components/site-header";
import {
  DEFAULT_DIVISION_PREDICTIONS,
  decodePredictions,
} from "@/lib/standings-predictions";

export const metadata: Metadata = {
  title: "NFL Division Predictions | Fantasy IQ",
  description:
    "Rank every NFL team within its division, save your picks, and share a timestamped prediction board.",
};

interface PredictionsPageProps {
  searchParams: Promise<{
    p?: string | string[];
    sharedAt?: string | string[];
  }>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function validTimestamp(value: string | undefined): string | null {
  return value && !Number.isNaN(Date.parse(value)) ? value : null;
}

function requireSeason() {
  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be configured as an integer");
  }
  return season;
}

export default async function PredictionsPage({ searchParams }: PredictionsPageProps) {
  const season = requireSeason();
  const params = await searchParams;
  const sharedPredictions = decodePredictions(first(params.p));
  const initialPredictions = sharedPredictions ?? DEFAULT_DIVISION_PREDICTIONS;
  const initialSharedAt = sharedPredictions
    ? validTimestamp(first(params.sharedAt))
    : null;

  return (
    <main className="app-shell predictions-app-shell">
      <SiteHeader activeTab="predictions" season={season} />

      <section className="page-intro predictions-intro">
        <div className="page-kicker">Season Forecast / {season} NFL Standings</div>
        <div className="title-row">
          <div>
            <h1>Division Predictions</h1>
            <p className="page-deck">
              Put every team in its predicted divisional finish from 1st through 4th.
              Drag team cards on desktop or use the arrows on any device.
            </p>
          </div>
          <div aria-label="Prediction board overview" className="snapshot">
            <div>
              <span>Conferences</span>
              <strong>2</strong>
            </div>
            <div>
              <span>Divisions</span>
              <strong>8</strong>
            </div>
            <div>
              <span>Teams</span>
              <strong>32</strong>
            </div>
          </div>
        </div>
        <div className="prediction-feature-strip" aria-label="Prediction features">
          <span><b>Rank</b> all eight divisions</span>
          <span><b>Save</b> picks saved on this device</span>
          <span><b>Share</b> a timestamped share link</span>
        </div>
      </section>

      <DivisionPredictor
        initialPredictions={initialPredictions}
        initialSharedAt={initialSharedAt}
      />
    </main>
  );
}
