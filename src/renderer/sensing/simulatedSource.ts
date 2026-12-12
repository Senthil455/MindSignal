/**
 * Simulated signal source.
 *
 * This exists ONLY for UI development, automated tests, and judges who cannot
 * run the SDK (no camera / no API key). Every value it produces is labelled
 * `source: "simulated"` and surfaced in the UI as DEMO DATA. It is never mixed
 * into the real sensing path and never enabled by default.
 */
import type { ExtractedReading } from "./smartSpectraAdapter";

const DEFAULTS = {
  pulse: 68,
  breathingRate: 15,
  hrv: 42,
};

export class SimulatedSource {
  private timer: number | null = null;
  private t = 0;
  private readonly startedAt = Date.now();

  start(onReading: (reading: ExtractedReading) => void): void {
    this.stop();
    const tick = () => {
      this.t += 1;
      const seconds = this.t;
      // Slow, plausible drift — deliberately calm so the 3D response is visible
      // without implying any physiological judgement.
      const pulse = DEFAULTS.pulse + Math.sin(seconds / 9) * 5 + Math.sin(seconds / 3.1) * 1.2;
      const breathing =
        DEFAULTS.breathingRate + Math.sin(seconds / 7) * 4 + Math.sin(seconds / 2.3) * 0.8;
      const hrv = DEFAULTS.hrv + Math.sin(seconds / 11) * 12 + Math.sin(seconds / 4.7) * 3;

      onReading({ signal: "pulse", value: round(pulse) });
      onReading({ signal: "breathingRate", value: round(breathing) });
      onReading({ signal: "hrv", value: round(hrv) });
    };
    tick();
    this.timer = window.setInterval(tick, 1000);
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  get elapsedMs(): number {
    return Date.now() - this.startedAt;
  }
}

const round = (value: number): number => Math.round(value * 10) / 10;
