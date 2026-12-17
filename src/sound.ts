let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType = "sine",
  gainValue = 0.08,
  delay = 0,
  endFrequency?: number,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startTime);
    if (endFrequency !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFrequency),
        startTime + duration,
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainValue, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  } catch {
    // Ignore audio errors when playback is blocked by browser policy
  }
}

export function playDiceRoll(): void {
  playTone(260, 0.055, "triangle", 0.06, 0, 190);
  playTone(340, 0.055, "triangle", 0.06, 0.05, 220);
  playTone(290, 0.06, "triangle", 0.06, 0.1, 210);
  playTone(410, 0.07, "sine", 0.05, 0.16, 280);
}

export function playStep(stepIndex = 0): void {
  const baseFreq = 320 + Math.min(stepIndex, 4) * 28;
  playTone(baseFreq, 0.055, "triangle", 0.05, 0, baseFreq * 0.72);
}

export function playCapture(): void {
  playTone(240, 0.12, "sawtooth", 0.07, 0, 95);
  playTone(150, 0.18, "triangle", 0.09, 0.04, 68);
}

export function playRosette(): void {
  playTone(523.25, 0.16, "sine", 0.08, 0);
  playTone(659.25, 0.18, "sine", 0.08, 0.07);
  playTone(783.99, 0.24, "sine", 0.08, 0.14);
}

export function playExit(): void {
  playTone(440, 0.12, "sine", 0.07, 0);
  playTone(659.25, 0.22, "triangle", 0.07, 0.08);
}

export function playBlocked(): void {
  playTone(220, 0.1, "triangle", 0.05, 0, 165);
}

export function playWin(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, 0.26, "triangle", 0.08, idx * 0.1);
  });
}

export function playLose(): void {
  const notes = [392.0, 349.23, 311.13, 261.63];
  notes.forEach((freq, idx) => {
    playTone(freq, 0.24, "sine", 0.06, idx * 0.11);
  });
}
