// Vibration API — fail silently if unsupported

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // silently ignore unsupported
  }
}

export const haptics = {
  correct(): void {
    vibrate(50);
  },
  wrong(): void {
    vibrate([100, 50, 100]);
  },
  personalBest(): void {
    vibrate([50, 30, 50, 30, 50]);
  },
  tick(): void {
    vibrate(30);
  },
};
