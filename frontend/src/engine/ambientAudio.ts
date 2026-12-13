import type { StickerAmbient } from "@kids-game/shared";

interface AmbientTrackProfile {
  tempoMs: number;
  cutoffHz: number;
  wave: OscillatorType;
  bassWave: OscillatorType;
  notes: readonly number[];
  bassNotes: readonly number[];
  stepGain: number;
  padGain: number;
}

const PROFILES: Record<StickerAmbient, AmbientTrackProfile> = {
  adventure: {
    tempoMs: 360,
    cutoffHz: 1400,
    wave: "triangle",
    bassWave: "sine",
    notes: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0],
    bassNotes: [130.81, 130.81, 196.0, 146.83],
    stepGain: 0.032,
    padGain: 0.022,
  },
  space: {
    tempoMs: 620,
    cutoffHz: 1100,
    wave: "sine",
    bassWave: "sine",
    notes: [329.63, 493.88, 659.25, 440.0, 392.0, 587.33],
    bassNotes: [110.0, 164.81, 146.83],
    stepGain: 0.028,
    padGain: 0.028,
  },
  volcano: {
    tempoMs: 280,
    cutoffHz: 950,
    wave: "triangle",
    bassWave: "sawtooth",
    notes: [196.0, 233.08, 261.63, 220.0, 196.0, 174.61],
    bassNotes: [98.0, 98.0, 116.54, 110.0],
    stepGain: 0.03,
    padGain: 0.018,
  },
  night: {
    tempoMs: 520,
    cutoffHz: 1050,
    wave: "sine",
    bassWave: "triangle",
    notes: [293.66, 349.23, 440.0, 523.25, 440.0, 349.23],
    bassNotes: [146.83, 110.0, 130.81],
    stepGain: 0.028,
    padGain: 0.022,
  },
  ocean: {
    tempoMs: 480,
    cutoffHz: 1200,
    wave: "sine",
    bassWave: "sine",
    notes: [261.63, 392.0, 440.0, 523.25, 440.0, 392.0],
    bassNotes: [130.81, 174.61, 196.0],
    stepGain: 0.03,
    padGain: 0.026,
  },
  candy: {
    tempoMs: 310,
    cutoffHz: 1650,
    wave: "triangle",
    bassWave: "sine",
    notes: [523.25, 659.25, 783.99, 659.25, 587.33, 783.99],
    bassNotes: [261.63, 196.0, 220.0, 196.0],
    stepGain: 0.024,
    padGain: 0.018,
  },
  cyber: {
    tempoMs: 240,
    cutoffHz: 1350,
    wave: "square",
    bassWave: "triangle",
    notes: [220.0, 261.63, 329.63, 440.0, 392.0, 329.63],
    bassNotes: [110.0, 110.0, 87.31, 98.0],
    stepGain: 0.02,
    padGain: 0.02,
  },
  boss: {
    tempoMs: 220,
    cutoffHz: 1150,
    wave: "sawtooth",
    bassWave: "triangle",
    notes: [220.0, 220.0, 261.63, 311.13, 293.66, 261.63],
    bassNotes: [110.0, 110.0, 130.81, 146.83],
    stepGain: 0.024,
    padGain: 0.022,
  },
};

let ambCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let lowpass: BiquadFilterNode | null = null;
let timerId: number | null = null;
let currentKind: StickerAmbient | null = null;
let currentMuted = false;
let stepIndex = 0;

function ensureAudioNodes(profile: AmbientTrackProfile): {
  ctx: AudioContext;
  filter: BiquadFilterNode;
  gain: GainNode;
} | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;

  if (!ambCtx) {
    ambCtx = new Ctor();
  }
  if (ambCtx.state === "suspended") {
    void ambCtx.resume().catch(() => {});
  }
  if (!masterGain) {
    masterGain = ambCtx.createGain();
    masterGain.gain.setValueAtTime(currentMuted ? 0.0001 : 0.75, ambCtx.currentTime);
    masterGain.connect(ambCtx.destination);
  } else {
    const now = ambCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(currentMuted ? 0.0001 : 0.75, now, 0.06);
  }
  if (!lowpass) {
    lowpass = ambCtx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.connect(masterGain);
  }
  lowpass.frequency.setTargetAtTime(profile.cutoffHz, ambCtx.currentTime, 0.08);

  return { ctx: ambCtx, filter: lowpass, gain: masterGain };
}

function scheduleNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  durSec: number,
  type: OscillatorType,
  peak: number
): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peak, now + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
  osc.connect(g);
  g.connect(dest);
  osc.start(now);
  osc.stop(now + durSec + 0.04);
}

export function startAmbient(kind: StickerAmbient = "adventure", muted = false): void {
  currentMuted = muted;
  if (muted) {
    stopAmbient();
    return;
  }
  if (currentKind === kind && timerId !== null) {
    setAmbientMuted(false);
    return;
  }

  stopAmbient();
  currentKind = kind;
  stepIndex = 0;

  try {
    const profile = PROFILES[kind] ?? PROFILES.adventure;
    const nodes = ensureAudioNodes(profile);
    if (!nodes) return;

    const tick = () => {
      if (currentMuted || currentKind !== kind) return;
      try {
        const active = ensureAudioNodes(profile);
        if (!active) return;
        const note = profile.notes[stepIndex % profile.notes.length]!;
        scheduleNote(
          active.ctx,
          active.filter,
          note,
          (profile.tempoMs / 1000) * 1.15,
          profile.wave,
          profile.stepGain
        );
        if (stepIndex % 2 === 0) {
          const bass = profile.bassNotes[Math.floor(stepIndex / 2) % profile.bassNotes.length]!;
          scheduleNote(
            active.ctx,
            active.filter,
            bass,
            (profile.tempoMs / 1000) * 2.1,
            profile.bassWave,
            profile.padGain
          );
        }
        stepIndex += 1;
      } catch {
        // Ignore restricted audio state safely
      }
    };

    tick();
    timerId = window.setInterval(tick, profile.tempoMs);
  } catch {
    // Ignore non-browser audio restrictions
  }
}

export function setAmbientMuted(muted: boolean): void {
  currentMuted = muted;
  try {
    if (ambCtx && masterGain) {
      const now = ambCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.75, now, 0.06);
    }
  } catch {
    // Ignore audio context errors
  }
  if (muted) {
    stopAmbient();
  }
}

export function stopAmbient(): void {
  if (timerId !== null && typeof window !== "undefined") {
    window.clearInterval(timerId);
    timerId = null;
  }
  currentKind = null;
  try {
    if (ambCtx && masterGain) {
      const now = ambCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.05);
    }
  } catch {
    // Ignore cleanup errors
  }
}
