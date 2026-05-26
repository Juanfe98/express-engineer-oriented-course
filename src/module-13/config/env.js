// =============================================================================
// ENVIRONMENT VARIABLE MANAGEMENT
// =============================================================================
// Node.js >= 20.6: node --env-file=.env src/module-13/index.js
// Older Node: import 'dotenv/config' at top of index.js

const REQUIRED_IN_PRODUCTION = [
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
];

export function validateEnv() {
  if (process.env.NODE_ENV !== 'production') return;

  const missing = REQUIRED_IN_PRODUCTION.filter(key => !process.env[key]);

  if (missing.length > 0) {
    console.error('[FATAL] Missing required environment variables:');
    missing.forEach(key => console.error(`  - ${key}`));
    process.exit(1);
  }
}

export const env = {
  nodeEnv:       process.env.NODE_ENV ?? 'development',
  port:          Number(process.env.PORT) || 3013,
  isProduction:  process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV !== 'production',
  redisUrl:      process.env.REDIS_URL ?? 'redis://localhost:6379',
};
