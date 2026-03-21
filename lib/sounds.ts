// Web Audio API — programmatic sound generation, no external libraries

const MUTE_KEY = "speedspell_mute";

export function isMuted(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(MUTE_KEY) === "true";
}

export function setMuted(val: boolean): void {
  localStorage.setItem(MUTE_KEY, val.toString());
}

export function toggleMute(): boolean {
  const next = !isMuted();
  setMuted(next);
  return next;
}

class SoundEngine {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    frequency: number,
    startTime: number,
    duration: number,
    gainValue: number,
    type: OscillatorType = "sine",
    endFrequency?: number
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime + startTime);
    if (endFrequency !== undefined) {
      osc.frequency.linearRampToValueAtTime(endFrequency, ctx.currentTime + startTime + duration);
    }

    gain.gain.setValueAtTime(gainValue, ctx.currentTime + startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startTime + duration);

    osc.start(ctx.currentTime + startTime);
    osc.stop(ctx.currentTime + startTime + duration + 0.01);
  }

  /** Short ascending chime — correct word (~150ms) */
  correct(): void {
    if (isMuted()) return;
    this.playTone(440, 0, 0.08, 0.3, "sine");
    this.playTone(660, 0.07, 0.1, 0.25, "sine");
  }

  /** Descending buzz — wrong word (~200ms) */
  wrong(): void {
    if (isMuted()) return;
    this.playTone(200, 0, 0.18, 0.3, "sawtooth", 120);
  }

  /** Subtle click — timer tick (last 5 seconds) */
  tick(): void {
    if (isMuted()) return;
    this.playTone(800, 0, 0.04, 0.1, "square");
  }

  /** Descending tone sequence — game over */
  gameOver(): void {
    if (isMuted()) return;
    this.playTone(440, 0, 0.18, 0.3, "sine");
    this.playTone(350, 0.2, 0.18, 0.25, "sine");
    this.playTone(260, 0.4, 0.3, 0.2, "sine");
  }

  /** Ascending fanfare (3 notes) — new personal best */
  personalBest(): void {
    if (isMuted()) return;
    this.playTone(440, 0, 0.12, 0.3, "sine");
    this.playTone(550, 0.14, 0.12, 0.3, "sine");
    this.playTone(660, 0.28, 0.25, 0.35, "sine");
  }
}

export const soundEngine = new SoundEngine();
