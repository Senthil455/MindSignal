# Demo video script

Target 2:20–2:45. Record at 1440×900 or 1920×1080, 30 fps. Sound on (the app hums softly).

**Rules for an honest demo**

- Never show simulated values while calling them SmartSpectra data. If you need simulated values
  for a section, keep the amber `DEMO DATA` pill visible and say so out loud.
- Never show the API key. Crop or blur `.env.local`, terminal output and any config file.
- The live signal must visibly change on screen and visibly change gameplay in the same shot.

---

### 0:00–0:15 — Hook

- Title screen, let the wordmark breathe for a second.
- VO: *"The network went silent. There's one operator left, and the station doesn't take
  button presses anymore — it reads your body."*

### 0:15–0:40 — Consent and sensing

- Click **Begin transmission** → *How it works* briefing (one sentence).
- Consent screen: scroll so the purpose / storage / telemetry bullets are readable.
- Click **Enable camera and start**.
- Cut to the setup screen with the preview live and the signal panel visible.
- Wait for `LIVE` on pulse and breathing. Call it out: *"That's a real SmartSpectra reading from
  the camera, not a mock."*

### 0:40–1:30 — Gameplay (the essential section)

- Enter the network map. Note 4 of 5 stations are dark.
- **Mission 01 (aim):** swing the dish into the amber arc; the beam brightens as the pulse-derived
  carrier control moves. Hold the lock → station restored.
- **Mission 02 (timing):** point at the overlay text `Breathing → gate period x.xx s`, then breathe
  deliberately faster/slower for a few seconds so the sweep visibly speeds up and slows down. Then
  hit three packets.
- **Mission 03 (align):** show the target waveform drifting at a rate set by HRV; drag to align and
  hold.

### 1:30–1:50 — The arc

- Back to the map with several stations online.
- Briefly show Mission 04 combining two phases.
- Trigger the final transmission; let the network light up.
- Summary screen: stations restored, session time, signal-driven interactions. Say explicitly:
  *"No health score, no stress estimate — these are game statistics."*

### 1:50–2:10 — Engineering

- Show `src/renderer/sensing/smartSpectraAdapter.ts` with the `requestedMetrics` line and the
  documented field paths.
- Show `src/renderer/sensing/signalEngine.ts` (validation → smoothing → clamp).
- Show `docs/SIGNAL_MAPPING.md` table.
- Show the repo tree briefly.

### 2:10–2:35 — Privacy and close

- Settings → Data handling details (consent + telemetry text on screen).
- VO: *"Telemetry is one aggregate, identifier-free session summary — no frames, no measured
  values — and you can switch it off right here. Nothing from the camera is ever stored."*
- Click **Stop sensing** so the camera indicator clears on camera.
- End on the wordmark and tagline.

---

## Pre-record checklist

- [ ] Key works, all three signals report, `LIVE` visible
- [ ] Notifications silenced; no other camera app open
- [ ] Window is 1440×900 or larger (HUD not clipped)
- [ ] Volume ~35%, ambient audio audible but not clipping
- [ ] Desktop files/folders hidden; no API key anywhere on screen
- [ ] One clean run-through before recording
- [ ] Export 1080p, upload unlisted-public, link added to README and the DEV post

## Tweets/short cut (optional)

15-second vertical: consent → `LIVE` reading → Mission 02 sweep changing with breathing →
"your body is the controller". Keep the `DEMO DATA` distinction visible if you use demo values.
