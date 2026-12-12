import type { SensingApi } from "../sensing/useSensing";
import { SignalPanel } from "../components/SensingPanel";
import { Panel, Pill } from "../components/ui";

export function SensingSetupScreen({
  sensing,
  onStartCamera,
  onUseDemo,
  onContinue,
  onBack,
}: {
  sensing: SensingApi;
  onStartCamera: () => void;
  onUseDemo: () => void;
  onContinue: () => void;
  onBack: () => void;
}) {
  const anyValid = ["pulse", "breathingRate", "hrv"].some(
    (name) => sensing.snapshot[name as "pulse"]?.status === "valid",
  );
  const busy = sensing.diagnostics.state === "starting";

  return (
    <div className="screen-center">
      <div className="stack wide">
        <div className="setup-grid">
          <Panel title="Human signal initialisation" subtitle="Presage SmartSpectra">
            <p>
              SmartSpectra measures from your camera on-device. Sit still, keep your face and upper
              chest in frame and keep the light steady on your face — no screen glare or flickering
              lamps. A reading usually appears within 10–30 seconds.
            </p>
            <ul className="status-line">
              <li>
                Camera:{" "}
                {sensing.stream ? (
                  <Pill tone="ok">ACTIVE</Pill>
                ) : (
                  <Pill tone="neutral">INACTIVE</Pill>
                )}
              </li>
              <li>
                Pipeline: <Pill tone={busy ? "warn" : "neutral"}>{sensing.diagnostics.state.toUpperCase()}</Pill>
              </li>
              <li>
                Valid signals:{" "}
                <Pill tone={anyValid ? "live" : "neutral"}>{anyValid ? "RECEIVING" : "NONE YET"}</Pill>
              </li>
            </ul>

            {sensing.diagnostics.errorCode !== undefined ? (
              <p className="warn-text">
                SDK error {sensing.diagnostics.errorCode}
                {sensing.diagnostics.retryable ? " (retryable)" : ""} —{" "}
                {sensing.diagnostics.message}
              </p>
            ) : null}

            <div className="row wrap gap">
              <button className="btn primary" onClick={onStartCamera} disabled={busy || !sensing.hasApiKey}>
                {sensing.mode === "live" ? "Restart camera sensing" : "Start camera sensing"}
              </button>
              <button className="btn ghost" onClick={onUseDemo}>
                Use labelled demo signals
              </button>
            </div>

            <p className="muted small">
              Demo mode produces simulated numbers, clearly marked DEMO DATA. It exists for judges
              without a camera or API key and for UI development. The real sensing path is never
              mixed with it.
            </p>
          </Panel>

          <SignalPanel sensing={sensing} />
        </div>

        <div className="row end">
          <button className="btn" onClick={onBack}>
            Back
          </button>
          <button className="btn primary" onClick={onContinue}>
            Enter the station
          </button>
        </div>
      </div>
    </div>
  );
}
