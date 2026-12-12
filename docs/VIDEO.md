# Explainer video

**Published:** <https://youtu.be/2ZUkWMDLbAw>

`docs/video/mindsignal-explainer.mp4` — 2:46, 1920×1080, H.264 video + **48 kHz stereo AAC-LC**
audio at −16.4 LUFS, 8 MB.

An eight-scene explanation of the project, followed by footage of the application itself running,
followed by a closing card. It is built entirely from this repository: the visuals are rendered
from `scripts/video/explainer.html` and captured from the real Electron app, and the narration is
synthesised locally.

## What it is, and what it is not

**This is an explainer, not the challenge demo.** Every second of sensing footage in it is
**demo data**, visibly labelled `DEMO DATA` in the app's top bar, in the signal panel, and again
under the derived controls. It never claims to be a SmartSpectra measurement, and the narration
says so out loud.

The Presage challenge requires the submitted demo to show a **real live signal** changing gameplay.
That shot still has to be recorded on a machine with a camera and an API key — this video cannot
substitute for it. Use this one as the explanation/pitch video and as a storyboard for pacing, or
re-cut the last section around real footage once it exists.

## Structure

| Time | Section |
|---|---|
| 0:00 | Title |
| 0:08 | The problem — dashboards prove measurement, not experience |
| 0:29 | The game — five stations, three puzzles, one operator |
| 0:46 | The honest engineering problem — slow signals, bounded controls |
| 1:09 | The signal engine — validate, smooth, normalise, clamp |
| 1:24 | Integration — main process, MessagePort, renderer adapter |
| 1:38 | Consent and data handling |
| 1:55 | The application running (demo data, labelled) |
| 2:32 | Closing card — repo, tagline |

The three narration lines that matter most, verbatim: *"The player never sees a health score, and
is never asked to raise or lower anything."* / *"when a signal drops out, every control falls back
to a mid-range default, so a dropout can never make a puzzle unwinnable."* / *"No health score, no
stress estimate, no emotion inference."*

## How it is built

No screen recorder and no editor. Everything is deterministic and re-runnable:

```bash
powershell -NoProfile -File scripts/video/make-vo.ps1   # SAPI narration → build/vo/*.wav
npx electron scripts/video/capture-explainer.cjs        # deck → build/explainer/*.png
npx electron scripts/video/capture-app.cjs              # real app → build/app/*.png
node scripts/video/build-video.mjs                     # ffmpeg → docs/video/*.mp4
```

- `scripts/video/explainer.html` — the deck itself, styled to the app's palette and typography. It
  is a normal web page; `showScene(n)` drives it.
- `scripts/video/capture-explainer.cjs` — renders the deck in Electron and grabs frames with
  `webContents.capturePage()`. Each scene is held for the length of its narration line plus
  padding, and the real per-frame timestamp is recorded.
- `scripts/video/capture-app.cjs` — runs the **real built renderer** with the same preload and IPC
  contract as `src/main/main.ts`, clicks through the player flow with synthetic DOM events, points
  the pointer at the aim puzzle's target azimuth by reading it out of the HUD, and captures frames.
  It touches no production code.
- `scripts/video/narration.json` — the narration, one entry per line, in the order it is spoken.
- `scripts/video/build-video.mjs` — turns the per-frame timestamps into ffmpeg concat lists so
  playback speed is correct despite capture running at ~11 fps, scales the deck to 1080p, letterboxes
  the 1440×900 app capture to 16:9 on the app's own background colour, mixes the narration onto the
  timeline with `adelay` + `amix`, normalises to −16 LUFS and fades in and out.

`docs/video/build/` is scratch space and is git-ignored.

## Audio note (worth knowing)

`loudnorm` resamples its output to **96 kHz** internally. The first build of this video carried a
96 kHz AAC track that some players render as silence — the file was correct and every decoder-based
level check passed, but it played silent. The chain now ends with
`aresample=48000,aformat=sample_rates=48000`, and `build-video.mjs` fails loudly if the final file's
audio is not 48 kHz stereo or if any of six sampled windows is quieter than −45 dB. If playback is
ever silent again, check the sample rate before assuming the mix is empty:

```bash
ffprobe -v error -select_streams a -show_entries stream=sample_rate,channels -of default=nw=1 docs/video/mindsignal-explainer.mp4
```

## Known limitations

- **The narration is a Windows SAPI voice** (Microsoft David), not a human. It is clear and
  correctly paced but unmistakably synthetic. Replace it by swapping the WAVs in
  `build/vo/` (same file names), or by re-recording `narration.json` yourself, and re-running the
  last step.
- **Motion is captured at ~11 fps**, not 30. Slow camera moves and UI fades look fine; fast
  gameplay would not. The player-flow footage is deliberately slow-paced to suit this.
- **The app capture is 1440×900 letterboxed into 1080p**, so the UI sits at about 86% scale with
  96 px bars on each side.
- The demo segment shows station 01 only. Stations 02–05 need real play to look convincing.
