/** Fills 0→80% of the bar quickly; use `zipStageProgress` for the real work segment (80→100%). */
export function createIllusionRamp(
  setProgress: (n: number) => void,
  durationMs = 320
): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      setProgress(Math.round(t * 80));
      if (t >= 1) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/** Map completed steps to the final 20% of the bar (80–100). */
export function zipStageProgress(completed: number, total: number): number {
  if (total <= 0) return 100;
  return 80 + Math.round((20 * completed) / total);
}
