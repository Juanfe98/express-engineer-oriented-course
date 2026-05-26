// =============================================================================
// ENVIRONMENT VARIABLE MANAGEMENT
// =============================================================================
// Pattern: validate all required env vars at startup.
// Fail fast — crash immediately with a clear message rather than fail silently
// mid-request hours later.
//
// Node.js >= 20.6: use --env-file=.env flag (no dotenv package needed).
//   node --env-file=.env src/module-08/index.js
//
// If you need dotenv for older Node.js versions:
//   import 'dotenv/config';   ← add at very top of index.js, before all imports
//
// SECURITY RULES:
//   1. Never commit .env files — add .env to .gitignore immediately
//   2. Never log env vars — console.log(process.env) leaks secrets to stdout
//   3. Never pass process.env directly to functions — extract and name what you need
//   4. Use separate .env files per environment (.env.dev, .env.staging, .env.prod)
//   5. In production: use a secrets manager (AWS Secrets Manager, Vault, etc.)
// =============================================================================

const REQUIRED_IN_PRODUCTION = [
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
];

export function validateEnv() {
  if (process.env.NODE_ENV !== 'production') return;

  const missing = REQUIRED_IN_PRODUCTION.filter(key => !process.env[key]);

  if (missing.length > 0) {
    // Crash immediately — a server with missing secrets is misconfigured
    console.error('[FATAL] Missing required environment variables:');
    missing.forEach(key => console.error(`  - ${key}`));
    process.exit(1);
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT) || 3009,
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV !== 'production',
};
