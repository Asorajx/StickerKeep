import { planFrames, totalTime } from '../shared/limits';

/* Plays frames on repeat, as the sticker would show them. Call the result to stop. */
export function play(durations: number[], show: (index: number) => void) {
  const plan = planFrames(durations);
  const length = totalTime(plan.map((frame) => frame.duration));
  const began = performance.now();
  let shown = -1;

  let request = requestAnimationFrame(function next(now) {
    const time = ((now - began) / 1000) % length;
    const { index } = plan.findLast((frame) => frame.start <= time) ?? plan[0];

    if (index !== shown) {
      shown = index;
      show(index);
    }

    request = requestAnimationFrame(next);
  });

  return () => cancelAnimationFrame(request);
}
