/**
 * Mission definitions.
 *
 * Puzzles are built from three reusable interactions. Each interaction is
 * *shaped* by a live signal but never *gated* by a physiological target: the
 * player is never asked to reach or avoid a particular pulse, breathing rate or
 * HRV value. Success conditions are game actions only.
 *
 *  aim    -> steer the antenna arc and hold the lock (pulse shapes carrier glow)
 *  timing -> hit the moving gate (breathing rate shapes sweep cadence)
 *  align  -> keep two waveforms overlapped (HRV shapes continuous drift)
 */

export type TaskKind = "aim" | "timing" | "align";

export interface AimTask {
  kind: "aim";
  label: string;
  instruction: string;
  targetAzimuth: number;
  toleranceDeg: number;
  holdMs: number;
}

export interface TimingTask {
  kind: "timing";
  label: string;
  instruction: string;
  hits: number;
  /** Window width as a fraction of the sweep range. */
  windowFraction: number;
}

export interface AlignTask {
  kind: "align";
  label: string;
  instruction: string;
  holdMs: number;
  /** Alignment tolerance in normalized units (0..1). */
  tolerance: number;
}

export type MissionTask = AimTask | TimingTask | AlignTask;

export interface StationDef {
  id: string;
  index: number;
  name: string;
  codename: string;
  brief: string;
  objective: string;
  tasks: MissionTask[];
  /** Signal whose live changes are most visible in this mission. */
  emphasis: "pulse" | "breathingRate" | "hrv" | "all";
}

export const STATIONS: StationDef[] = [
  {
    id: "station-01",
    index: 1,
    name: "Station 01 — The Relay",
    codename: "RELAY",
    brief:
      "The relay mast is intact but its azimuth motor is dead. Aim the dish by hand and hold the lock while the carrier re-phases.",
    objective: "Steer the antenna onto the receiver arc and hold for 2 seconds.",
    emphasis: "pulse",
    tasks: [
      {
        kind: "aim",
        label: "Calibrate azimuth",
        instruction:
          "Move the mouse (or ← → keys) to swing the dish. Hold the highlighted arc until the carrier locks.",
        targetAzimuth: 34,
        toleranceDeg: 7,
        holdMs: 2000,
      },
    ],
  },
  {
    id: "station-02",
    index: 2,
    name: "Station 02 — The Echo Array",
    codename: "ECHO ARRAY",
    brief:
      "The echo array only accepts a packet sent inside a narrow cadence gate. The gate's rhythm is tied to your live breathing cadence.",
    objective: "Send three packets through the moving gate.",
    emphasis: "breathingRate",
    tasks: [
      {
        kind: "timing",
        label: "Match the cadence",
        instruction:
          "Press SPACE (or click TRANSMIT) when the sweep crosses the lit gate. The sweep speed follows your live breathing cadence.",
        hits: 3,
        windowFraction: 0.16,
      },
    ],
  },
  {
    id: "station-03",
    index: 3,
    name: "Station 03 — The Split Frequency",
    codename: "SPLIT FREQ",
    brief:
      "Two phase-locked waveforms have drifted apart. Re-align them using the fine control while the carrier drifts continuously.",
    objective: "Overlap the waveforms and hold them together for 1.5 seconds.",
    emphasis: "hrv",
    tasks: [
      {
        kind: "align",
        label: "Phase alignment",
        instruction:
          "Drag the slider, or use A / D, to align the amber trace with the target trace. The drift follows your live HRV control.",
        holdMs: 1500,
        tolerance: 0.055,
      },
    ],
  },
  {
    id: "station-04",
    index: 4,
    name: "Station 04 — The Interference Field",
    codename: "INTERFERENCE",
    brief:
      "Ionised interference is scattering the packet stream. Phase-correct first, then push packets through the jittering gate.",
    objective: "Align the carrier, then send two packets through the gate.",
    emphasis: "all",
    tasks: [
      {
        kind: "align",
        label: "Suppress interference",
        instruction:
          "Align the amber carrier with the target trace and hold it to cancel the interference.",
        holdMs: 1200,
        tolerance: 0.06,
      },
      {
        kind: "timing",
        label: "Push packets",
        instruction:
          "Press SPACE (or TRANSMIT) inside the gate. Interference narrows the window.",
        hits: 2,
        windowFraction: 0.12,
      },
    ],
  },
  {
    id: "station-05",
    index: 5,
    name: "Station 05 — The Final Beacon",
    codename: "FINAL BEACON",
    brief:
      "The last station in the chain. Everything you have learned is needed here: aim, cadence and phase.",
    objective: "Aim the beacon, phase-lock the carrier, then send the final packet.",
    emphasis: "all",
    tasks: [
      {
        kind: "aim",
        label: "Aim the beacon",
        instruction: "Swing the beacon onto the far receiver arc and hold the lock.",
        targetAzimuth: -52,
        toleranceDeg: 6,
        holdMs: 1600,
      },
      {
        kind: "align",
        label: "Phase-lock",
        instruction: "Bring the carrier into phase and hold it.",
        holdMs: 1200,
        tolerance: 0.06,
      },
      {
        kind: "timing",
        label: "Final packet",
        instruction: "Send one packet through the gate to complete the transmission.",
        hits: 1,
        windowFraction: 0.15,
      },
    ],
  },
];

export const getStation = (id: string): StationDef | undefined =>
  STATIONS.find((station) => station.id === id);

export const TOTAL_STATIONS = STATIONS.length;
