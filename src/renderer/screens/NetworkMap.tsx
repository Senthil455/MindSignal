import { useState } from "react";
import { STATIONS, getStation } from "../game/missions";
import { isStationUnlocked, nextStation } from "../game/progress";
import type { SensingApi } from "../sensing/useSensing";
import { SignalPanel } from "../components/SensingPanel";
import { StationScene } from "../components/StationScene";
import { Pill } from "../components/ui";

export function NetworkMapScreen({
  sensing,
  restored,
  onStartMission,
  onFinale,
  reducedMotion,
}: {
  sensing: SensingApi;
  restored: string[];
  onStartMission: (stationId: string) => void;
  onFinale: () => void;
  reducedMotion: boolean;
}) {
  const suggested = nextStation(restored) ?? STATIONS[0].id;
  const [selectedId, setSelectedId] = useState(suggested);
  const selected = getStation(selectedId) ?? STATIONS[0];
  const allRestored = restored.length >= STATIONS.length;
  const unlocked = isStationUnlocked(selected.id, restored);

  return (
    <div className="network-shell">
      <div className="network-stage">
        <StationScene
          state={{
            mode: allRestored ? "finale" : "network",
            azimuthDeg: 18,
            targetAzimuthDeg: null,
            energy: sensing.controls.carrierIntensity,
            beamOn: false,
            lockProgress: 0,
            restoredCount: restored.length,
            activeStationIndex: selected.index - 1,
            interference: 0,
          }}
          reducedMotion={reducedMotion}
          className="scene-canvas network-scene"
        />

        <div className="network-header">
          <div>
            <span className="eyebrow">The network</span>
            <h1>{restored.length} of {STATIONS.length} stations online</h1>
          </div>
          <div className="row gap">
            {allRestored ? <Pill tone="ok">NETWORK RESTORED</Pill> : <Pill tone="warn">SIGNAL SILENT</Pill>}
          </div>
        </div>

        <div className="network-list">
          {STATIONS.map((station) => {
            const isRestored = restored.includes(station.id);
            const isUnlocked = isStationUnlocked(station.id, restored);
            return (
              <button
                key={station.id}
                className={`station-card ${selected.id === station.id ? "selected" : ""} ${
                  isRestored ? "restored" : ""
                }`}
                onClick={() => setSelectedId(station.id)}
                aria-pressed={selected.id === station.id}
              >
                <span className="station-number">{String(station.index).padStart(2, "0")}</span>
                <span className="station-name">{station.codename}</span>
                <span className={`station-state ${isRestored ? "online" : isUnlocked ? "available" : "locked"}`}>
                  {isRestored ? "● ONLINE" : isUnlocked ? "○ OFFLINE" : "⊘ LOCKED"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="network-side">
        <div className="network-side-scroll">
          <div className="mission-brief">
            <span className="eyebrow">{selected.codename}</span>
            <h2>{selected.name}</h2>
            <p>{selected.brief}</p>
            <p className="objective">
              <strong>Objective</strong> {selected.objective}
            </p>
            <p className="muted small">
              Phases: {selected.tasks.map((task) => task.label).join(" → ")}
            </p>
            <button
              className="btn primary block"
              disabled={!unlocked || restored.includes(selected.id)}
              onClick={() => onStartMission(selected.id)}
            >
              {restored.includes(selected.id)
                ? "Station restored"
                : unlocked
                  ? "Start mission"
                  : "Restore the previous station first"}
            </button>
            {allRestored ? (
              <button className="btn primary block" onClick={onFinale}>
                Send the final transmission
              </button>
            ) : null}
          </div>

          <SignalPanel sensing={sensing} showPreview />
        </div>
      </aside>
    </div>
  );
}
