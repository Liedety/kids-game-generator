export type RetroSfxKind =
  | "jump"
  | "doubleJump"
  | "dash"
  | "shoot"
  | "coin"
  | "key"
  | "switch"
  | "powerup"
  | "stomp"
  | "bossHit"
  | "bounce"
  | "checkpoint"
  | "teleport"
  | "hurt"
  | "levelClear"
  | "win"
  | "micStart"
  | "micStop";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType = "square",
  gainPeak = 0.08,
  delay = 0
): void {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(40, freqEnd),
    now + duration
  );
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Synthesizes crisp 8-bit chiptune sound effects without external audio assets. */
export function playRetroSfx(kind: RetroSfxKind, muted = false): void {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (kind) {
      case "jump":
        playTone(ctx, 260, 540, 0.11, "square", 0.07);
        break;
      case "doubleJump":
        playTone(ctx, 380, 760, 0.12, "square", 0.07);
        break;
      case "dash":
        playTone(ctx, 480, 180, 0.09, "triangle", 0.09);
        break;
      case "shoot":
        playTone(ctx, 880, 260, 0.09, "square", 0.07);
        break;
      case "coin":
        playTone(ctx, 987, 987, 0.06, "square", 0.07, 0);
        playTone(ctx, 1318, 1318, 0.14, "square", 0.07, 0.06);
        break;
      case "key":
        playTone(ctx, 740, 740, 0.06, "square", 0.07, 0);
        playTone(ctx, 988, 988, 0.06, "square", 0.07, 0.06);
        playTone(ctx, 1480, 1480, 0.14, "square", 0.07, 0.12);
        break;
      case "switch":
        playTone(ctx, 330, 660, 0.08, "triangle", 0.08, 0);
        playTone(ctx, 660, 495, 0.1, "square", 0.06, 0.07);
        break;
      case "powerup":
        playTone(ctx, 440, 554, 0.07, "square", 0.07, 0);
        playTone(ctx, 554, 659, 0.07, "square", 0.07, 0.07);
        playTone(ctx, 659, 880, 0.14, "square", 0.08, 0.14);
        break;
      case "stomp":
        playTone(ctx, 240, 560, 0.1, "square", 0.08);
        break;
      case "bossHit":
        playTone(ctx, 190, 85, 0.12, "sawtooth", 0.09, 0);
        playTone(ctx, 320, 140, 0.12, "square", 0.07, 0.06);
        break;
      case "bounce":
        playTone(ctx, 220, 880, 0.18, "triangle", 0.09);
        break;
      case "checkpoint":
        playTone(ctx, 523, 523, 0.07, "square", 0.06, 0);
        playTone(ctx, 659, 659, 0.07, "square", 0.06, 0.07);
        playTone(ctx, 784, 784, 0.12, "square", 0.06, 0.14);
        break;
      case "teleport":
        playTone(ctx, 620, 290, 0.08, "triangle", 0.07, 0);
        playTone(ctx, 290, 820, 0.12, "triangle", 0.07, 0.07);
        break;
      case "hurt":
        playTone(ctx, 220, 95, 0.18, "sawtooth", 0.07);
        break;
      case "levelClear":
        playTone(ctx, 523, 523, 0.08, "square", 0.07, 0);
        playTone(ctx, 659, 659, 0.08, "square", 0.07, 0.08);
        playTone(ctx, 784, 784, 0.14, "square", 0.08, 0.16);
        break;
      case "win":
        playTone(ctx, 523, 523, 0.09, "square", 0.07, 0);
        playTone(ctx, 659, 659, 0.09, "square", 0.07, 0.09);
        playTone(ctx, 784, 784, 0.09, "square", 0.07, 0.18);
        playTone(ctx, 1046, 1046, 0.24, "square", 0.08, 0.27);
        break;
      case "micStart":
        playTone(ctx, 523, 659, 0.07, "triangle", 0.08, 0);
        playTone(ctx, 784, 784, 0.1, "triangle", 0.08, 0.07);
        break;
      case "micStop":
        playTone(ctx, 659, 523, 0.07, "triangle", 0.08, 0);
        playTone(ctx, 440, 440, 0.1, "triangle", 0.07, 0.07);
        break;
    }
  } catch {
    // Ignore audio context restriction errors
  }
}
