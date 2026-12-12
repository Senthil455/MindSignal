import { useEffect, useState } from "react";
import { STATIONS } from "../game/missions";
import { formatDuration, type SessionSummary } from "../game/progress";
import type { SensingApi } from "../sensing/useSensing";
import { StationScene } from "../components/StationScene";
import { Panel, Pill } from "../components/ui";

export function StationCompleteScreen({
  stationId,
  durationMs,
  restored,
  onContinue,
  onFinale,
}: {
  stationId: string;
  durationMs: number;
  restored: string[];
  onContinue: () => void;
  onFinale: () => void;
}) {
  const station = STATIONS.find((entry) => entry.id === stationId);
  const allRestored = restored.length >= STATIONS.length;

  return (
    <div className="screen-center">
      <div className="stack">
        <div className="complete-card">
          <Pill tone="ok">STATION RESTORED</Pill>
          <h1>{station?.name ?? "Station restored"}</h1>
          <p>
            Link established in {formatDuration(durationMs)}. {restored.length} of{" "}
            {STATIONS.length} stations are online.
          </p>
          <div className="network-dots">
            {STATIONS.map((entry) => (
              <span
                key={entry.id}
                className={restored.includes(entry.id) ? "dot online" : "dot"}
                title={entry.codename}
              >
                {String(entry.index).padStart(2, "0")}
              </span>
            ))}
          </div>
          {allRestored ? (
            <button className="btn primary large" onClick={onFinale}>
              Send the final transmission
            </button>
          ) : (
            <button className="btn primary large" onClick={onContinue}>
              Return to the network
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const FINALE_LINES = [
  "All five relays are answering.",
  "The carrier is holding at full amplitude.",
  "Somewhere beyond the interference, someone is receiving.",
];

export function FinaleScreen({
  sensing,
  reducedMotion,
  onSummary,
}: {
  sensing: SensingApi;
  reducedMotion: boolean;
  onSummary: () => void;
}) {
  const [line, setLine] = useState(0);

  useEffect(() => {
    if (line >= FINALE_LINES.length) return;
    const timer = window.setTimeout(() => setLine((value) => value + 1), 2200);
    return () => window.clearTimeout(timer);
  }, [line]);

  return (
    <div className="finale-shell">
      <StationScene
        state={{
          mode: "finale",
          azimuthDeg: 0,
          targetAzimuthDeg: null,
          energy: sensing.controls.carrierIntensity,
          beamOn: true,
          lockProgress: 1,
          restoredCount: STATIONS.length,
          activeStationIndex: -1,
          interference: 0,
        }}
        reducedMotion={reducedMotion}
        className="scene-canvas finale-scene"
      />
      <div className="finale-overlay">
        <p className="eyebrow">Final transmission</p>
        <h1>Connection restored.</h1>
        <p className="finale-text">Humanity is no longer disconnected.</p>
        <ul className="finale-lines">
          {FINALE_LINES.map((text, index) => (
            <li key={text} className={index < line ? "visible" : ""}>
              {text}
            </li>
          ))}
        </ul>
        <button className="btn primary large" onClick={onSummary}>
          View session summary
        </button>
      </div>
    </div>
  );
}

export function SummaryScreen({
  summary,
  sensing,
  onRestart,
  onQuit,
  onStopSensing,
}: {
  summary: SessionSummary;
  sensing: SensingApi;
  onRestart: () => void;
  onQuit: () => void;
  onStopSensing: () => void;
}) {
  return (
    <div className="screen-center">
      <div className="stack wide">
        <Panel title="Session summary" subtitle="Everything below is a game statistic, not a health metric">
          <div className="summary-grid">
            <div>
              <span>Stations restored</span>
              <b>
                {summary.stationsRestored}/{summary.stationsTotal}
              </b>
            </div>
            <div>
              <span>Missions completed</span>
              <b>{summary.missionsCompleted}</b>
            </div>
            <div>
              <span>Session time</span>
              <b>{formatDuration(summary.totalMs)}</b>
            </div>
            <div>
              <span>Signal-driven interactions</span>
              <b>{summary.signalInteractions}</b>
            </div>
          </div>

          <p className="muted">
            Input mode:{" "}
            {sensing.mode === "live"
              ? "live SmartSpectra sensing"
              : sensing.mode === "simulated"
                ? "labelled demo signals"
                : "keyboard and mouse"}{" "}
            · {summary.eventCount} events recorded in memory for this session only.
          </p>

          <div className="row wrap gap">
            <button className="btn primary" onClick={onRestart}>
              Play again
            </button>
            <button className="btn" onClick={onStopSensing}>
              Stop sensing
            </button>
            <button className="btn ghost" onClick={onQuit}>
              Quit
            </button>
          </div>

          <p className="muted small">
            No camera frames, images or signal history were stored. Closing the app erases this
            session.
          </p>
        </Panel>
      </div>
    </div>
  );
}
