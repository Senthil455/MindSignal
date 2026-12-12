import { describe, expect, it } from "vitest";
import {
  appendEvent,
  computeSummary,
  emptySession,
  formatDuration,
  isStationUnlocked,
  nextStation,
} from "../src/renderer/game/progress";
import { STATIONS } from "../src/renderer/game/missions";

describe("station progression", () => {
  it("only unlocks the first station at the start", () => {
    expect(isStationUnlocked(STATIONS[0].id, [])).toBe(true);
    expect(isStationUnlocked(STATIONS[1].id, [])).toBe(false);
  });

  it("unlocks the next station after the previous is restored", () => {
    expect(isStationUnlocked(STATIONS[1].id, [STATIONS[0].id])).toBe(true);
    expect(isStationUnlocked(STATIONS[2].id, [STATIONS[0].id])).toBe(false);
    expect(nextStation([STATIONS[0].id])).toBe(STATIONS[1].id);
  });

  it("returns null when every station is restored", () => {
    expect(nextStation(STATIONS.map((station) => station.id))).toBeNull();
  });

  it("rejects unknown station ids", () => {
    expect(isStationUnlocked("station-99", [])).toBe(false);
  });
});

describe("session summary", () => {
  it("counts only game actions, never physiology", () => {
    let session = emptySession();
    session = { ...session, startedAtMs: 1_000, restored: [STATIONS[0].id], interactions: 7 };
    session = appendEvent(session, "mission-complete", "station-01", 61_000);

    const summary = computeSummary(session, 121_000);
    expect(summary.stationsRestored).toBe(1);
    expect(summary.stationsTotal).toBe(STATIONS.length);
    expect(summary.missionsCompleted).toBe(1);
    expect(summary.totalMs).toBe(120_000);
    expect(summary.signalInteractions).toBe(7);
    expect(summary.usedFallbackOnly).toBe(true);
    expect(Object.keys(summary)).not.toContain("pulse");
  });

  it("caps the in-memory event log", () => {
    let session = emptySession();
    for (let i = 0; i < 400; i += 1) session = appendEvent(session, "interaction", `e${i}`);
    expect(session.events.length).toBe(300);
    expect(session.events.at(-1)?.detail).toBe("e399");
  });

  it("formats durations", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(95_000)).toBe("1:35");
  });
});

describe("mission definitions", () => {
  it("every mission has at least one task and a stated objective", () => {
    for (const station of STATIONS) {
      expect(station.tasks.length).toBeGreaterThan(0);
      expect(station.objective.length).toBeGreaterThan(10);
      for (const task of station.tasks) {
        expect(task.instruction.length).toBeGreaterThan(20);
      }
    }
  });

  it("uses only the three supported interaction kinds", () => {
    const kinds = new Set(STATIONS.flatMap((station) => station.tasks.map((task) => task.kind)));
    expect([...kinds].sort()).toEqual(["aim", "align", "timing"]);
  });

  it("keeps every puzzle solvable without any physiological target", () => {
    for (const station of STATIONS) {
      for (const task of station.tasks) {
        if (task.kind === "aim") {
          expect(task.targetAzimuth).toBeGreaterThanOrEqual(-75);
          expect(task.targetAzimuth).toBeLessThanOrEqual(75);
          expect(task.toleranceDeg).toBeGreaterThan(2);
        }
        if (task.kind === "timing") {
          expect(task.hits).toBeGreaterThan(0);
          expect(task.windowFraction).toBeGreaterThan(0.08);
          expect(task.windowFraction).toBeLessThan(0.5);
        }
        if (task.kind === "align") {
          expect(task.tolerance).toBeGreaterThan(0.02);
          expect(task.holdMs).toBeGreaterThan(500);
        }
      }
    }
  });
});
