import { describe, it, expect } from 'vitest';
import { promisePool } from './promise-pool.js';

const delay = (ms, val) => new Promise(res => setTimeout(() => res(val), ms));

describe('promisePool', () => {
  it('returns [] for empty tasks', async () => {
    expect(await promisePool([], 1)).toEqual([]);
  });

  it('preserves result order regardless of completion order', async () => {
    const tasks = [
      () => delay(100, 'slow'),
      () => delay(10,  'fast'),
      () => delay(50,  'mid'),
    ];
    const results = await promisePool(tasks, 3);
    expect(results).toEqual(['slow', 'fast', 'mid']);
  });

  it('returns Error instance for failing tasks, does not abort pool', async () => {
    const tasks = [
      () => Promise.resolve('ok'),
      () => Promise.reject(new Error('boom')),
      () => Promise.resolve('also ok'),
    ];
    const results = await promisePool(tasks, 2);
    expect(results[0]).toBe('ok');
    expect(results[1]).toBeInstanceOf(Error);
    expect(results[1].message).toBe('boom');
    expect(results[2]).toBe('also ok');
  });

  it('runs sequentially when concurrency=1', async () => {
    const order = [];
    const tasks = [1, 2, 3].map(n => async () => {
      order.push(`start-${n}`);
      await delay(10);
      order.push(`end-${n}`);
      return n;
    });
    await promisePool(tasks, 1);
    expect(order).toEqual(['start-1', 'end-1', 'start-2', 'end-2', 'start-3', 'end-3']);
  });

  it('runs all in parallel when concurrency >= tasks.length', async () => {
    const starts = [];
    const tasks = [1, 2, 3].map(n => async () => {
      starts.push(n);
      await delay(50);
      return n;
    });
    const start = Date.now();
    await promisePool(tasks, 10);
    const elapsed = Date.now() - start;
    expect(starts).toEqual([1, 2, 3]); // all started immediately
    expect(elapsed).toBeLessThan(100);  // not sequential
  });

  it('respects concurrency limit', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const tasks = Array.from({ length: 10 }, () => async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await delay(20);
      inFlight--;
    });
    await promisePool(tasks, 3);
    expect(maxInFlight).toBeLessThanOrEqual(3);
  });

  it('handles all tasks failing', async () => {
    const tasks = [1, 2, 3].map(n => () => Promise.reject(new Error(`fail-${n}`)));
    const results = await promisePool(tasks, 2);
    expect(results).toHaveLength(3);
    results.forEach(r => expect(r).toBeInstanceOf(Error));
  });
});
