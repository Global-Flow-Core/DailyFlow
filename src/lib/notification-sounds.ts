"use client";

export const MESSAGE_SOUNDS = {
  chime: { label: "Carillon", notes: [784, 988] },
  soft: { label: "Doux", notes: [523, 659] },
  digital: { label: "Digital", notes: [880, 1175, 880] },
  pulse: { label: "Pulse", notes: [660, 660, 880] },
  bell: { label: "Cloche", notes: [1047, 784] },
} as const;

export type MessageSound = keyof typeof MESSAGE_SOUNDS;

let audioContext: AudioContext | null = null;

function getAudioContext() {
  if (typeof window === "undefined" || !window.AudioContext) return null;
  audioContext ??= new window.AudioContext();
  return audioContext;
}

/** Call from a user gesture to unlock audio on browsers that require it. */
export function unlockMessageAudio() {
  const context = getAudioContext();
  if (context?.state === "suspended") {
    void context.resume().catch(() => undefined);
  }
}

export function playMessageSound(sound: MessageSound, volume = 65) {
  if (typeof window === "undefined" || volume <= 0) return;
  try {
    const context = getAudioContext();
    if (!context) return;
    const play = () => {
      const preset = MESSAGE_SOUNDS[sound] ?? MESSAGE_SOUNDS.chime;
      const now = context.currentTime;
      preset.notes.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = now + index * 0.16;
        oscillator.type = sound === "bell" ? "sine" : "triangle";
        oscillator.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, (volume / 100) * 0.12), start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.16);
      });
    };
    if (context.state === "suspended") {
      void context.resume().then(play).catch(() => undefined);
    } else {
      play();
    }
  } catch {
    // Audio is optional: visual notifications continue if the browser blocks sound.
  }
}
