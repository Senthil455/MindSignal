import { useEffect, useRef } from "react";
import type { SensingApi } from "../sensing/useSensing";
import { SIGNAL_META, SIGNAL_NAMES } from "../sensing/signalEngine";
import type { SignalStatus } from "../sensing/types";
import { Pill } from "./ui";

const statusTone: Record<SignalStatus, "ok" | "warn" | "neutral" | "danger"> = {
  valid: "ok",
  waiting: "neutral",
  idle: "neutral",
  stale: "warn",
  unavailable: "warn",
  error: "danger",
};

const statusLabel: Record<SignalStatus, string> = {
  valid: "LIVE",
  waiting: "WAITING",
  idle: "IDLE",
  stale: "STALE",
  unavailable: "NO READING",
  error: "ERROR",
};

export function CameraPreview({ stream }: { stream: MediaStream | null }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    if (stream) void video.play().catch(() => undefined);
  }, [stream]);

  return (
    <div className="preview">
      <video ref={videoRef} muted playsInline className={stream ? "preview-video" : "preview-video off"} />
      {stream ? null : <span className="preview-placeholder">Camera inactive</span>}
      {stream ? <span className="preview-mirror-note">live camera · not recorded</span> : null}
    </div>
  );
}

export function SignalPanel({
  sensing,
  showPreview = true,
  compact = false,
}: {
  sensing: SensingApi;
  showPreview?: boolean;
  compact?: boolean;
}) {
  const { diagnostics, snapshot, controls, mode } = sensing;
  const demo = mode === "simulated" || diagnostics.usingSimulatedSignals;

  return (
    <div className={`signal-panel ${compact ? "compact" : ""}`.trim()}>
      <div className="signal-panel-head">
        <span className="eyebrow">Human signal</span>
        {demo ? (
          <Pill tone="demo">DEMO DATA — NOT LIVE</Pill>
        ) : mode === "live" ? (
          <Pill tone="live">LIVE SMARTSPECTRA</Pill>
        ) : (
          <Pill tone="neutral">KEYBOARD / MOUSE</Pill>
        )}
      </div>

      {showPreview ? <CameraPreview stream={sensing.stream} /> : null}

      <ul className="signal-list">
        {SIGNAL_NAMES.map((name) => {
          const sample = snapshot[name];
          const meta = SIGNAL_META[name];
          const status = sample?.status ?? "idle";
          return (
            <li key={name}>
              <div className="signal-row">
                <span className="signal-name">{meta.shortLabel}</span>
                <span className="signal-reading">
                  {sample?.value !== null && sample?.value !== undefined
                    ? `${sample.value.toFixed(1)} ${meta.unit}`
                    : "—"}
                </span>
                <Pill tone={statusTone[status]}>{statusLabel[status]}</Pill>
              </div>
              {!compact ? (
                <p className="signal-note">
                  {status === "valid" ? meta.description : sample?.reason ?? meta.description}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      {!compact ? (
        <div className="derived">
          <p className="derived-head">
            Derived controls — computed by this app, not measurements
          </p>
          <div className="derived-grid">
            <div>
              <span>Carrier intensity</span>
              <b>{controls.carrierIntensity.toFixed(2)}</b>
            </div>
            <div>
              <span>Gate period</span>
              <b>{(controls.timingPeriodMs / 1000).toFixed(2)} s</b>
            </div>
            <div>
              <span>Phase drift</span>
              <b>{controls.modulationDrift.toFixed(2)}</b>
            </div>
          </div>
        </div>
      ) : null}

      <p className="sensing-message">
        {diagnostics.message ??
          (mode === "off"
            ? "Sensing is off. Keyboard and mouse controls remain available."
            : "Waiting for a valid signal…")}
      </p>
    </div>
  );
}
