import { expect, test } from 'vitest';
import { fitSize, planFrames } from '../shared/limits';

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
