import type { SensingApi } from "../sensing/useSensing";
import { Panel, Pill } from "../components/ui";
import type { Settings } from "../settings";

export function SettingsScreen({
  settings,
  onChange,
  sensing,
  onStopSensing,
  onPrivacy,
  onDeleteLocalData,
  onQuit,
  onBack,
}: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  sensing: SensingApi;
  onStopSensing: () => void;
  onPrivacy: () => void;
  onDeleteLocalData: () => void;
  onQuit: () => void;
  onBack: () => void;
}) {
  return (
    <div className="screen-center">
      <div className="stack wide">
        <Panel title="Settings" subtitle="Audio, motion and data">
          <div className="settings-grid">
            <label className="setting">
              <span>Master volume</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.volume * 100)}
                onChange={(event) => onChange({ volume: Number(event.target.value) / 100 })}
              />
              <b>{Math.round(settings.volume * 100)}%</b>
            </label>

            <label className="setting">
              <span>Reduced motion</span>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(event) => onChange({ reducedMotion: event.target.checked })}
              />
              <small>Stops ambient particle drift.</small>
            </label>

            <label className="setting">
              <span>SmartSpectra telemetry</span>
              <input
                type="checkbox"
                checked={settings.telemetry}
                onChange={(event) => onChange({ telemetry: event.target.checked })}
              />
              <small>
                Aggregate, identifier-free session summaries only — no frames, no measured values.
                Applies to the next sensing session you start.
              </small>
            </label>
          </div>

          <div className="settings-sensing">
            <span className="eyebrow">Sensing</span>
            <div className="row wrap gap center-v">
              <Pill tone={sensing.mode === "live" ? "live" : sensing.mode === "simulated" ? "demo" : "neutral"}>
                {sensing.mode === "live"
                  ? "LIVE"
                  : sensing.mode === "simulated"
                    ? "DEMO DATA"
                    : "OFF"}
              </Pill>
              <span className="muted">{sensing.diagnostics.message ?? "Idle"}</span>
              <button className="btn" onClick={onStopSensing} disabled={sensing.mode === "off"}>
                Stop sensing
              </button>
            </div>
          </div>

          <div className="row wrap gap">
            <button className="btn ghost" onClick={onPrivacy}>
              Data handling details
            </button>
            <button className="btn ghost" onClick={onDeleteLocalData}>
              Delete local data
            </button>
            <button className="btn danger" onClick={onQuit}>
              Quit MindSignal
            </button>
          </div>
        </Panel>

        <div className="row end">
          <button className="btn primary" onClick={onBack}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}
