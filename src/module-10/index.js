// =============================================================================
// MODULE 10: Testing — Entry Point
// =============================================================================
// index.js is now a thin wrapper. All app logic lives in app.js (createApp).
// This separation is what makes the app testable.
//
// Run:   npm run m10
// Test:  npm test
// Watch: npm run test:watch
// =============================================================================

import { validateEnv, env } from './config/env.js';
import { logger } from './logger/index.js';
import { createApp } from './app.js';

validateEnv();

const app = createApp();

app.listen(env.port, () => {
  logger.info({ port: env.port }, 'Module 10 — Testing started');
  logger.info('Run tests: npm test');
});
