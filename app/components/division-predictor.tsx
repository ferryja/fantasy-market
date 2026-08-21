"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import {
  DEFAULT_DIVISION_PREDICTIONS,
  NFL_DIVISIONS,
  buildPredictionShareUrl,
  decodePredictions,
  encodePredictions,
  findTeam,
  formatPredictionTimestamp,
  moveTeam,
  teamLogoUrl,
  type Conference,
  type DivisionId,
  type DivisionPredictions,
} from "../../lib/standings-predictions";

const STORAGE_KEY = "fantasy-iq-division-predictions-v1";

interface SavedPredictions {
  predictions: DivisionPredictions;
  savedAt: string;
}

interface DraggedTeam {
  divisionId: DivisionId;
  teamId: string;
}

interface DivisionPredictorProps {
  initialPredictions: DivisionPredictions;
  initialSharedAt: string | null;
}

function clonePredictions(predictions: DivisionPredictions): DivisionPredictions {
  return Object.fromEntries(
    NFL_DIVISIONS.map((division) => [
      division.id,
      [...predictions[division.id]],
    ]),
  ) as DivisionPredictions;
}

function readSavedPredictions(): SavedPredictions | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as
      | SavedPredictions
      | null;
    if (!parsed?.savedAt || !parsed.predictions) {
      return null;
    }
    const validated = decodePredictions(encodePredictions(parsed.predictions));
    return validated ? { predictions: validated, savedAt: parsed.savedAt } : null;
  } catch {
    return null;
  }
}

function reorderForDrop(
  predictions: DivisionPredictions,
  divisionId: DivisionId,
  draggedId: string,
  targetId: string,
): DivisionPredictions {
  const order = [...predictions[divisionId]];
  const from = order.indexOf(draggedId);
  const to = order.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) {
    return predictions;
  }
  order.splice(from, 1);
  order.splice(to, 0, draggedId);
  return { ...predictions, [divisionId]: order };
}

export function DivisionPredictor({
  initialPredictions,
  initialSharedAt,
}: DivisionPredictorProps) {
  const [predictions, setPredictions] = useState(() =>
    clonePredictions(initialPredictions),
  );
  const [dragged, setDragged] = useState<DraggedTeam | null>(null);
  const [notice, setNotice] = useState(() =>
    initialSharedAt
      ? `Shared ${formatPredictionTimestamp(initialSharedAt, "UTC")}`
      : "Drag teams or use the arrow buttons to set each division from 1st to 4th.",
  );

  useEffect(() => {
    if (initialSharedAt) {
      return;
    }
    const saved = readSavedPredictions();
    if (saved) {
      const restore = window.setTimeout(() => {
        setPredictions(clonePredictions(saved.predictions));
        setNotice(`Saved ${formatPredictionTimestamp(saved.savedAt)}`);
      }, 0);
      return () => window.clearTimeout(restore);
    }
  }, [initialSharedAt]);

  function handleMove(
    divisionId: DivisionId,
    teamId: string,
    direction: -1 | 1,
  ) {
    setPredictions((current) => moveTeam(current, divisionId, teamId, direction));
    setNotice("Unsaved changes");
  }

  function handleDrop(divisionId: DivisionId, targetId: string) {
    if (!dragged || dragged.divisionId !== divisionId) {
      setDragged(null);
      return;
    }
    setPredictions((current) =>
      reorderForDrop(current, divisionId, dragged.teamId, targetId),
    );
    setDragged(null);
    setNotice("Unsaved changes");
  }

  function handleSave() {
    const savedAt = new Date().toISOString();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ predictions, savedAt } satisfies SavedPredictions),
    );
    setNotice(`Saved ${formatPredictionTimestamp(savedAt)}`);
  }

  async function handleShare() {
    const sharedAt = new Date().toISOString();
    const url = buildPredictionShareUrl(window.location.href, predictions, sharedAt);
    const timestamp = formatPredictionTimestamp(sharedAt);
    window.history.replaceState({}, "", url);
    const shareData = {
      title: "My Fantasy IQ NFL division predictions",
      text: `My NFL division predictions — shared ${timestamp}`,
      url,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        setNotice(`Shared ${timestamp}`);
      } else {
        await navigator.clipboard.writeText(url);
        setNotice(`Share link copied ${timestamp}`);
      }
    } catch {
      setNotice(`Share link created ${timestamp}`);
    }
  }

  function handleReset() {
    setPredictions(clonePredictions(DEFAULT_DIVISION_PREDICTIONS));
    localStorage.removeItem(STORAGE_KEY);
    window.history.replaceState({}, "", window.location.pathname);
    setNotice("Board reset — arrange teams from 1st to 4th.");
  }

  return (
    <section className="prediction-workspace">
      <header className="prediction-toolbar">
        <div>
          <span className="page-kicker">Your 2026 Forecast</span>
          <h2>Rank every NFL division</h2>
          <p aria-live="polite" className="prediction-notice">
            {notice}
          </p>
        </div>
        <div className="prediction-actions">
          <button className="prediction-button secondary" onClick={handleReset} type="button">
            Reset board
          </button>
          <button className="prediction-button secondary" onClick={handleSave} type="button">
            Save picks
          </button>
          <button className="prediction-button primary" onClick={handleShare} type="button">
            Share picks
          </button>
        </div>
      </header>

      {(["AFC", "NFC"] as const).map((conference: Conference) => (
        <section className="conference-board" key={conference}>
          <header className="conference-heading">
            <span>{conference}</span>
            <div aria-hidden="true" />
            <small>Conference division forecast</small>
          </header>
          <div className="division-grid">
            {NFL_DIVISIONS.filter(
              (division) => division.conference === conference,
            ).map((division) => (
              <article className="division-card" key={division.id}>
                <header>
                  <span>{conference}</span>
                  <h3>{conference} {division.name}</h3>
                  <small>Predicted finish</small>
                </header>
                <ol aria-label={`${conference} ${division.name} predicted standings`}>
                  {predictions[division.id].map((teamId, index) => {
                    const team = findTeam(division, teamId);
                    return (
                      <li
                        className={`prediction-team${
                          dragged?.teamId === team.id ? " dragging" : ""
                        }`}
                        draggable
                        key={team.id}
                        onDragEnd={() => setDragged(null)}
                        onDragOver={(event) => event.preventDefault()}
                        onDragStart={() =>
                          setDragged({ divisionId: division.id, teamId: team.id })
                        }
                        onDrop={() => handleDrop(division.id, team.id)}
                        style={{ "--team-color": team.color } as React.CSSProperties}
                      >
                        <span className="prediction-rank">{index + 1}</span>
                        <Image
                          alt={`${team.name} logo`}
                          height="42"
                          loading="lazy"
                          src={teamLogoUrl(team.id)}
                          unoptimized
                          width="42"
                        />
                        <span className="prediction-team-name">
                          <strong>{team.name}</strong>
                          <small>{team.id}</small>
                        </span>
                        <span className="prediction-team-controls">
                          <button
                            aria-label={`Move ${team.name} up`}
                            disabled={index === 0}
                            onClick={() => handleMove(division.id, team.id, -1)}
                            type="button"
                          >
                            ↑
                          </button>
                          <button
                            aria-label={`Move ${team.name} down`}
                            disabled={index === 3}
                            onClick={() => handleMove(division.id, team.id, 1)}
                            type="button"
                          >
                            ↓
                          </button>
                        </span>
                        <span aria-hidden="true" className="drag-handle">⋮⋮</span>
                      </li>
                    );
                  })}
                </ol>
              </article>
            ))}
          </div>
        </section>
      ))}

      <footer className="prediction-privacy-note">
        <strong>Save</strong> keeps your picks in this browser. <strong>Share</strong> creates a
        timestamped link containing the board so anyone opening it sees the same rankings.
      </footer>
    </section>
  );
}
