import { STATIONS } from "./missions";

export interface SessionEvent {
  atMs: number;
  kind: "mission-start" | "mission-complete" | "signal-live" | "fallback" | "sensing-start" | "sensing-stop" | "interaction";
  detail: string;
}

export interface SessionState {
  startedAtMs: number | null;
  restored: string[];
  durationsMs: Record<string, number>;
  interactions: number;
  events: SessionEvent[];
}

export const emptySession = (): SessionState => ({
  startedAtMs: null,
  restored: [],
  durationsMs: {},
  interactions: 0,
  events: [],
});

/** Stations unlock in order: the first is always available. */
export function isStationUnlocked(stationId: string, restored: string[]): boolean {
  const index = STATIONS.findIndex((station) => station.id === stationId);
  if (index <= 0) return index === 0;
  return restored.includes(STATIONS[index - 1].id);
}

export function nextStation(restored: string[]): string | null {
  const station = STATIONS.find(
    (candidate) => !restored.includes(candidate.id) && isStationUnlocked(candidate.id, restored),
  );
  return station?.id ?? null;
}

export interface SessionSummary {
  stationsRestored: number;
  stationsTotal: number;
  missionsCompleted: number;
  totalMs: number;
  signalInteractions: number;
  usedFallbackOnly: boolean;
  eventCount: number;
}

export function computeSummary(session: SessionState, endedAtMs: number): SessionSummary {
  const signalInteractions = session.interactions;
  const sensingStarted = session.events.some((event) => event.kind === "sensing-start");
  return {
    stationsRestored: session.restored.length,
    stationsTotal: STATIONS.length,
    missionsCompleted: session.restored.length,
    totalMs:
      session.startedAtMs === null ? 0 : Math.max(0, endedAtMs - session.startedAtMs),
    signalInteractions,
    usedFallbackOnly: !sensingStarted,
    eventCount: session.events.length,
  };
}

const MAX_EVENTS = 300;

export function appendEvent(
  session: SessionState,
  kind: SessionEvent["kind"],
  detail: string,
  atMs = Date.now(),
): SessionState {
  const events = [...session.events, { atMs, kind, detail }];
  return { ...session, events: events.slice(-MAX_EVENTS) };
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
