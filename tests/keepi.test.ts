import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createMood, REACTIONS, type KeepiState } from '../frontend/mascot/keepi.ts';

let state: KeepiState;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const mood = () => createMood((next) => (state = next), 10_000);

test('a reaction returns to what is still going on', () => {
  const keepi = mood();
  const first = keepi.start();
  const second = keepi.start();

  keepi.react('confused');
  expect(state).toBe('confused');
  vi.advanceTimersByTime(REACTIONS.confused);
  expect(state).toBe('processing');

  first();
  first();
  expect(state).toBe('processing');
  second();
  expect(state).toBe('idle');
});

test('a repeated reaction starts again instead of queuing', () => {
  const keepi = mood();

  keepi.react('happy');
  vi.advanceTimersByTime(REACTIONS.happy - 100);
  keepi.react('happy');
  vi.advanceTimersByTime(REACTIONS.happy - 100);
  expect(state).toBe('happy');
  vi.advanceTimersByTime(100);
  expect(state).toBe('idle');
});

test('sleeps when left alone and is startled when poked awake', () => {
  const keepi = mood();

  vi.advanceTimersByTime(10_000);
  expect(state).toBe('sleeping');
  keepi.poke();
  expect(state).toBe('startled');
});

test('noticing the pointer neither wakes Keepi nor keeps it up', () => {
  const keepi = mood();

  keepi.hold('curious', true);
  vi.advanceTimersByTime(10_000);
  expect(state).toBe('sleeping');
  keepi.hold('curious', true);
  expect(state).toBe('sleeping');
  keepi.poke();
  expect(state).toBe('startled');
});

test('does not sleep while something is running', () => {
  mood().start();
  vi.advanceTimersByTime(60_000);
  expect(state).toBe('processing');
});
