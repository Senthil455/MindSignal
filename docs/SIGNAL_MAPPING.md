# Signal mapping

How raw SDK output becomes a bounded game control. The rule throughout: **measure → validate →
smooth → normalise → clamp → gameplay**. A raw measurement is never used as a frame-by-frame
input, and no puzzle requires a physiological value.

## Capability table

| Signal | SDK supports it | Requested | Verified live | Used in game | Notes |
|---|---|---|---|---|---|
| Pulse rate | Yes (`PULSE_RATE 15`) | Yes | **Not yet** | Yes | 12-second average, BPM, model-card range 40–110 |
| Breathing rate | Yes (`BREATHING_RATE 2`) | Yes | **Not yet** | Yes | breaths/min, fastest-updating control |
| HRV (RMSSD) | Yes (`HRV 17`) | Yes | **Not yet** | Yes | milliseconds; also exposes meanNn, sdnn, baevsky — unused |
| Arterial pressure trace | Yes (`16`) | Yes | n/a | No | Requested as part of the cardio bundle; used for the on-screen waveform by the SDK sample, not by this game |
| Chest / abdomen breathing | Yes (`0`, `1`) | Yes | n/a | No | Bundle companions |
| Facial expressions | Yes (`EXPRESSIONS 14`) | **No** | n/a | No | Deliberately not requested — no emotion inference |
| Blinking / talking | Yes (`12`, `13`) | No | n/a | No | Not used |
| EDA trace | Yes (`EDA_TRACE 10`) | No | n/a | No | Slower to produce a first sample |
| Head pose / gaze | **No such metric** | No | n/a | No | Aiming uses mouse / arrow keys; no head tracking is claimed |

Update this table after your first live run. If a signal does not report on your hardware, delete
its row from the UI promise rather than leaving an unverified claim.

## Per-signal configuration

| Signal | Unit | Plausibility guard | Stale after | EMA α | Baseline min span |
|---|---|---|---|---|---|
| Pulse | bpm | 40–110 (SDK model-card range) | 18 s | 0.25 | 6 bpm |
| Breathing | breaths/min | 4–40 (conservative app guard) | 15 s | 0.40 | 2.5 |
| HRV (RMSSD) | ms | 1–400 (conservative app guard) | 18 s | 0.25 | 8 ms |

The plausibility guards are **not** clinical thresholds and are never shown to the player as
targets. They exist so a corrupted number (a stray `0`, a `NaN`, a wildly out-of-range sample)
cannot move the game. Pulse bounds come from the published model card; breathing and HRV bounds
are application-chosen sanity limits and are labelled as such in code
(`src/renderer/sensing/signalEngine.ts`).

Stale windows are generous because pulse is a 12-second average and the SDK may drop samples
while conditions change.

## Pipeline

```
SDK metrics buffer
  → decodeMetrics()
  → extractReadings()          // documented field paths only
  → validateReading()          // finite + plausibility
  → Ema                        // per-signal smoothing
  → RollingBaseline            // session-relative normalisation
  → Channel status             // valid / stale / waiting / unavailable
  → SignalEngine.controls()    // bounded control state
  → game + Three.js
```

### Normalisation

`RollingBaseline` tracks an exponentially weighted mean and mean absolute deviation of the
player's own readings. A reading maps to `0..1` over a window of
`max(spread × 3, minSpan)` centred on that mean.

- Session-relative, so it does not encode any absolute "good" value.
- `minSpan` prevents sensor noise from saturating the control.
- Before the first sample the control is `0.5` (neutral).

This is control calibration, not grading: nothing in the UI implies a higher or lower value is
better.

## Control mapping

| Derived control | Source signal | Formula | Range | Used by |
|---|---|---|---|---|
| `carrierIntensity` | pulse | `0.35 + n × 0.65` (or `0.55` with no signal) | 0.35–1 | Beam brightness, dish feed pulse, overlay readout — Mission 01 & 05 |
| `timingPeriodMs` | breathing | `3400 − n × 1200` (or `2900`) | 2200–3400 ms | Sweep period of the timing gate — Mission 02, 04, 05 |
| `modulationDrift` | HRV | `0.1 + n × 0.75` (or `0.22`) | 0.1–0.85 | Rate/amplitude of continuous target drift — Mission 03, 04, 05 |

Where `n` is the normalised `0..1` channel value. Every formula keeps a **usable mid-range value
when the signal disappears**, so no mission becomes impossible. On staleness the control returns
to that neutral value rather than freezing at the last reading.

`inputMode` becomes `keyboard-mouse` when no channel is fresh or the player forces fallback;
`liveSignalActive` is false in that case. The UI shows this immediately.

## What the player is told

- The signal panel lists raw values with an explicit status (`LIVE`, `STALE`, `WAITING`,
  `NO READING`) and the unit.
- Derived controls are shown separately under the heading *"Derived controls — computed by this
  app, not measurements"*, with numeric values, and each puzzle states in words which control is
  driving it (e.g. `Breathing → gate period 2.74 s`).
- Demo values are labelled `DEMO DATA — NOT LIVE` everywhere they appear.

## Scoring

No physiological scoring exists. The session summary counts stations restored, missions
completed, session duration and signal-driven interactions — game actions only. No pulse target,
no HRV grade, no stress estimate, no wellness claim.

## Why the mappings are shaped this way

Pulse and HRV are slow signals (pulse is a 12-second average) and may be unavailable for long
stretches. Mapping them to continuous position would feel broken. Instead:

- **Pulse** shapes *appearance* (carrier brightness) — it is legible even when it changes slowly.
- **Breathing** shapes *cadence* (gate sweep period) — breathing rate moves the most, so it drives
  the most dynamic mechanic.
- **HRV** shapes *drift* (how fast the alignment target wanders) — a variation measure used for
  variation.

Each is bounded, so an extreme reading can never make a puzzle unwinnable.
