# Decision log

## 1. Desktop app on Electron with the official SDK split

**Context:** the challenge provides a Node.js/Electron starting point, and the SDK documents an
Electron-specific integration (`main` + `preload` + `renderer` entry points).
**Decision:** use Electron, and use the documented three-entry-point integration rather than the
headless Node SDK.
**Why:** the renderer SDK owns the camera and emits `streamAvailable`, which gives the player a
visible preview — the trust surface for a consent-based sensing app. The headless path has no
preview and would need a second camera open with `useCamera()`.
**Trade-off:** renderer→main frame shipping adds latency versus in-main capture; acceptable at
1280×720 for this experience.
**Verified:** build, launch, bridge bind. Not verified: a live session.

## 2. React + TypeScript + Three.js, no state library

**Decision:** React 18 with local `useState`/hooks; no Redux/Zustand/Jotai; Three.js directly
rather than React Three Fiber.
**Why:** the app's state is a small explicit phase union plus one session object. R3F would add a
second reconciler between the signal engine and the scene; direct Three.js with a ref-held state
object keeps the 60 fps loop free of React renders.
**Trade-off:** the scene component is imperative and must dispose resources manually (it does).

## 3. API key delivered at runtime, never bundled

**Decision:** the main process reads `SMARTSPECTRA_API_KEY` (env or `.env.local`) and exposes it
through the preload bridge; the renderer passes it to the SDK constructor.
**Why:** the official renderer constructor requires the key in the renderer, but a key compiled
into the bundle is a leaked key. Loading at runtime keeps it out of `dist/` and out of git.
**Trade-off:** anyone with access to the running app's renderer can read the key it was started
with. That is inherent to the SDK's renderer model; it is documented in
`docs/CONSENT_AND_DATA_HANDLING.md`.

## 4. One verified signal is enough; all three are shaped, none gate

**Decision:** pulse, breathing and HRV each modulate a bounded parameter. No mission requires a
physiological value.
**Why:** the challenge requires at least one live signal, and pulse/HRV are slow (pulse is a
12-second average) and can drop out. Making them gate progress would be fragile and would imply a
physiological target, which the brief prohibits.
**Trade-off:** the signal's influence is felt as cadence/brightness/drift rather than as a direct
"move the character" control. This is the honest way to use these signals.

## 5. Session-relative normalisation with a minimum span

**Decision:** `RollingBaseline` normalises around the player's own recent mean with a minimum
span, rather than a fixed physiological range.
**Why:** a fixed range would encode an implicit "normal", and the player's own variation would
barely move the control. A minimum span stops sensor noise from saturating it.
**Trade-off:** the first few seconds of a session have a mostly neutral control until enough
samples arrive.

## 6. Keyboard/mouse fallback for every mission

**Decision:** every puzzle is completable without a camera, and the fallback is offered on the
consent screen, not buried in settings.
**Why:** accessibility, judge reproducibility, and the SDK's own guidance that measurement
depends on device, lighting and positioning.

## 7. Simulated mode is isolated and always labelled

**Decision:** `SimulatedSource` is a separate class, only started by an explicit button, stamps
`source: "simulated"`, and the UI shows `DEMO DATA` wherever those values appear.
**Why:** the brief permits demo data but forbids presenting it as live SDK output.
**Trade-off:** the demo values are obviously synthetic (slow sine drift), which is the point.

## 8. Facial expression metrics are requested by neither

**Decision:** `EXPRESSIONS` (14) is not requested and no emotion inference is implemented.
**Why:** inferring emotion from a face is out of scope for a game about communication repair and
is exactly the kind of claim the brief warns about.

## 9. No head-pose aiming

**Decision:** aiming uses mouse/arrow keys; no head tracking is claimed.
**Why:** SmartSpectra's documented metrics do not include head pose or gaze. Face landmarks exist
but deriving robust head pose from them would be an unverified capability claim, and frame rate
would make it fragile.

## 10. Vite + esbuild instead of a heavier Electron toolchain

**Decision:** Vite builds the renderer; esbuild bundles main and preload to CJS.
**Why:** the SDK needs no native rebuild, so `electron-vite`/`electron-forge` add configuration
surface without solving a problem here. Two small build scripts are easier to audit.
**Trade-off:** main-process edits need a restart in dev (renderer keeps HMR).

## 11. Local storage limited to display settings

**Decision:** only volume, reduced motion and the telemetry preference are persisted.
**Why:** data minimisation. Progress is session-only, so no gameplay or physiological history
accumulates on disk.
**Trade-off:** closing the app loses progress; acceptable for a ~15 minute experience.
