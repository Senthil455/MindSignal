# Test plan and results

Last run: 12 December 2026 · Windows x64 · Node 24.14.1 · Electron 33 · SDK 3.5.0

## Automated

| Command | Scope | Result |
|---|---|---|
| `npm test` | 27 unit tests across 2 files | **PASS** (27/27) |
| `npm run typecheck` | `tsc --noEmit`, strict | **PASS** |
| `npm run build` | Vite renderer + esbuild main/preload | **PASS** |
| `npm run smoke` | boots the built app, asserts the title screen rendered and the preload bridge exists | **PASS** — `{"wordmark":"MindSignalThe Last Signal","buttons":2,"textLength":508,"bridge":true}` |

### Covered by unit tests

`tests/signalEngine.test.ts`

- validation rejects `NaN`, `Infinity`, `undefined`, strings, and out-of-range readings
- EMA seeds on first sample, damps a single spike
- `RollingBaseline` output is bounded `0..1` and neutral before data
- engine with no readings: no live signal, bounded controls, `keyboard-mouse` mode
- engine with fresh readings: `liveSignalActive`, controls inside every documented range
- staleness: after 20 s the channel is `stale`, its control is `null`, `liveSignalActive` false
- a rejected out-of-range reading does not overwrite the last good value
- simulated samples are stamped `source: "simulated"`
- forced fallback neutralises live controls but keeps them usable
- adapter extracts the documented field paths and returns `null` instead of inventing data
- processing status / error code / validation code translation

`tests/progress.test.ts`

- sequential station unlocking, unknown ids rejected, `null` when all restored
- summary counts game actions only and contains no physiological key
- in-memory event log caps at 300
- duration formatting
- every mission has tasks, objectives and instructions
- only the three supported task kinds exist
- every puzzle's tolerances stay in a playable band (solvable without any physiological target)

### Not covered by automation

- Real camera capture (requires hardware, a key and a human) — manual checklist below
- Three.js rendering correctness — verified only by the smoke check that the app renders, not by
  pixel assertions
- Audio playback

## Manual: live sensing

Not yet performed in this workspace (no API key). Run in order and tick each box.

1. [ ] `npm run dev` with a valid key in `.env.local`
2. [ ] Consent → *Enable camera and start* prompts for camera access
3. [ ] Preview appears, mirrored, with "live camera · not recorded"
4. [ ] Top-bar pill reads `LIVE SENSING`
5. [ ] Pulse reports with status `LIVE` (allow 10–30 s)
6. [ ] Breathing rate reports with status `LIVE`
7. [ ] HRV (RMSSD) reports with status `LIVE`
8. [ ] Note which of the three report on your hardware; update `SIGNAL_MAPPING.md`
9. [ ] Mission 02 sweep visibly changes period as breathing changes
10. [ ] Mission 03 target drift visibly changes rate as HRV control changes
11. [ ] Mission 01 beam brightness visibly responds to the pulse-derived carrier

## Manual: failure and edge cases

| Case | Expected | Verified |
|---|---|---|
| Camera permission denied | Plain-language error in setup, retry available, game still playable | ☐ |
| Camera in use by another app | SDK error 7 surfaced, no crash | ☐ |
| No API key | Consent explains it; demo + fallback still reachable | ✅ (shown in this workspace) |
| Bad/expired key | "Authentication failed — check your SmartSpectra API key." | ☐ |
| Credentials exhausted | "SmartSpectra credits are exhausted for this account." | ☐ |
| Face leaves frame | Validation hint ("No face found") shown | ☐ |
| Too dark / too bright | Corresponding hint shown | ☐ |
| Signal lost mid-mission | Channel goes `STALE`, controls neutral, puzzle still completable | ✅ logic covered by unit test |
| Stop sensing mid-mission | Camera released, mode pill returns to `KEYBOARD / MOUSE` | ☐ |
| App closed while sensing | Camera indicator clears, process exits | ☐ |
| Window resized / minimised | HUD stays readable; scene resizes | ☐ |
| Reduced motion on | Particle drift stops | ✅ (code path) |
| Telemetry off then start | `enableTelemetry: false` passed to the SDK | ☐ (verify in SDK logs) |

## Manual: full player flow

- [ ] Title → How it works → Consent → Setup → Network
- [ ] Mission 01 completes; station shows ONLINE
- [ ] Missions unlock in order 01 → 05
- [ ] Mission 04 runs align then timing phases
- [ ] Final beacon mission completes
- [ ] Final transmission plays; summary shows stations, missions, time, interactions
- [ ] Play again resets progress
- [ ] Settings: volume, reduced motion, telemetry, delete local data, quit
- [ ] `Esc` pauses a mission; resume and abandon both work

## Accessibility spot checks

- [ ] Tab reaches every button with a visible focus ring
- [ ] Station state is conveyed by text (`ONLINE` / `OFFLINE` / `LOCKED`), not colour alone
- [ ] Signal status is conveyed by text (`LIVE` / `STALE` / `WAITING`), not colour alone
- [ ] No text is smaller than ~11 px at 1280×720
- [ ] UI usable at 1024×640 and 1920×1080

## Regression policy

Any change to `signalEngine.ts`, `progress.ts` or `missions.ts` must keep `npm test` green. Any
change to the SDK adapter requires a manual live run, because the unit tests intentionally do not
simulate the native SDK.
