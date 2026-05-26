// Challenge 4: Promise Pool
// Docs: docs/module-14-interview-challenges.md#challenge-4-promise-pool
//
// Run tests: npx vitest run src/module-14/challenge-04-promise-pool/promise-pool.test.js

/**
 * Execute async tasks with bounded concurrency.
 *
 * @param {Array<() => Promise<T>>} tasks       - Array of zero-argument async functions
 * @param {number}                  concurrency  - Max simultaneous in-flight tasks
 * @returns {Promise<Array<T | Error>>}          - Results in same order as tasks; errors are Error instances
 */
export async function promisePool(tasks, concurrency) {
  // TODO: implement
  // Constraints:
  //   - results must be in same order as tasks
  //   - a failing task must not abort the pool (return Error instance in its slot)
  //   - exactly `concurrency` tasks in-flight at any moment
  //   - handle empty tasks array
  throw new Error('Not implemented');
}
