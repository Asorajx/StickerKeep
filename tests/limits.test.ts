import { expect, test } from 'vitest';
import { fitSize, isTooLong, place, planFrames, shorten, contentBounds } from '../shared/limits';

test('makes the longer side 512 and keeps the shape', () => {
  expect(fitSize(498, 498)).toEqual({ width: 512, height: 512 });
  expect(fitSize(200, 100)).toEqual({ width: 512, height: 256 });
  expect(fitSize(300, 600)).toEqual({ width: 256, height: 512 });
  expect(fitSize(900, 600)).toEqual({ width: 512, height: 342 });
});

test('drops frames that are faster than 30 per second', () => {
  const plan = planFrames(Array(15).fill(0.0303));

  expect(plan).toHaveLength(14);
  expect(plan.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(14 / 30);
});

test('keeps uneven timing without repeating frames', () => {
  const plan = planFrames([0.1, 0.5]);

  expect(plan.map((frame) => frame.index)).toEqual([0, 1]);
  expect(plan[1].start).toBeCloseTo(0.1);
  expect(plan[1].duration).toBeCloseTo(0.5);
});

test('keeps one part of a long animation, or speeds all of it up', () => {
  const durations = Array(6).fill(1);
  const trimmed = planFrames(shorten(durations, 2.5));
  const faster = planFrames(shorten(durations));

  expect(trimmed.map((frame) => frame.index)).toEqual([2, 3, 4, 5]);
  expect(trimmed[0].duration).toBeCloseTo(0.5);
  expect(faster.map((frame) => frame.index)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(faster.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(3);
  expect(planFrames(shorten(durations, 1, 0.5)).map((frame) => frame.index)).toEqual([1]);
  expect(isTooLong([3.01])).toBe(false);
  expect(isTooLong([3.02])).toBe(true);
});

test('covers the box, then zooms and moves without leaving it', () => {
  const box = { width: 100, height: 100 };

  expect(place(200, 100, box, 1, 0, 0)).toEqual({ left: -50, top: 0, width: 200, height: 100 });
  expect(place(100, 100, box, 0.5, 9, -9)).toEqual({ left: 75, top: -25, width: 50, height: 50 });
});

test('finds what can be seen across every frame', () => {
  const frame = (...seen: [number, number][]) => {
    const data = new Uint8ClampedArray(6 * 4 * 4);

    for (const [x, y] of seen) {
      data[(y * 6 + x) * 4 + 3] = 255;
    }

    return { width: 6, height: 4, data };
  };

  expect(contentBounds([frame([1, 1]), frame([4, 2])])).toEqual({ left: 1, top: 1, width: 4, height: 2 });
  expect(contentBounds([frame()])).toEqual({ left: 0, top: 0, width: 6, height: 4 });
});
