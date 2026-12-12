/**
 * Minimal Web Audio ambience and UI tones.
 *
 * Everything here is synthesised at runtime — no audio files, no third-party
 * assets, nothing to license. Audio is optional and starts only after a user
 * gesture, per browser autoplay rules.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private started = false;

  get isRunning(): boolean {
    return this.started;
  }

  start(volume = 0.35): void {
    if (this.started) return;
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);

      // Low station hum: two detuned oscillators through a lowpass.
      const ambience = ctx.createGain();
      ambience.gain.value = 0.09;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 320;
      ambience.connect(filter).connect(master);

      const oscA = ctx.createOscillator();
      oscA.type = "sine";
      oscA.frequency.value = 54;
      const oscB = ctx.createOscillator();
      oscB.type = "triangle";
      oscB.frequency.value = 81.5;
      const oscBGain = ctx.createGain();
      oscBGain.gain.value = 0.35;
      oscA.connect(ambience);
      oscB.connect(oscBGain).connect(ambience);
      oscA.start();
      oscB.start();

      this.ctx = ctx;
      this.master = master;
      this.ambienceGain = ambience;
      this.started = true;
    } catch {
      // Audio is a nicety; never let it break the experience.
    }
  }

  setVolume(volume: number): void {
    if (this.master) {
      this.master.gain.value = Math.max(0, Math.min(1, volume));
    }
  }

  /** Short UI tone. `kind` changes pitch, not semantics. */
  blip(kind: "tap" | "confirm" | "deny" | "restore" = "tap"): void {
    if (!this.ctx || !this.master) return;
    const frequencies: Record<string, number> = {
      tap: 520,
      confirm: 720,
      deny: 196,
      restore: 880,
    };
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === "deny" ? "sawtooth" : "sine";
      osc.frequency.value = frequencies[kind];
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.34);
    } catch {
      // ignore
    }
  }

  setAmbience(level: number): void {
    if (this.ambienceGain) {
      this.ambienceGain.gain.value = Math.max(0, Math.min(0.2, 0.09 * level));
    }
  }

  dispose(): void {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.master = null;
    this.ambienceGain = null;
    this.started = false;
  }
}

export const audio = new AudioEngine();
