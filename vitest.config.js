import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // ESM-native — no transforms needed since the project uses "type": "module"
    environment: 'node',

    // Include pattern — module-10 and module-14 challenge tests
    include: [
      'src/module-10/__tests__/**/*.test.js',
      'src/module-14/**/*.test.js',
    ],

    // Global test APIs (describe, it, expect, vi) — no import needed in test files
    globals: true,

    // Isolate each test file in its own worker — prevents state leakage between files
    isolate: true,

    // Print a line per test — easier to spot which test failed
    reporter: 'verbose',
  },
});
