// =============================================================================
// MODULE 16: Auth config (bound to AUTH_CONFIG_TOKEN in di/container.ts)
// =============================================================================
// SYSTEM DESIGN NOTE — config is a dependency, not an ambient singleton:
// Treating config as just another injectable token has two payoffs:
//   1. Tests can bind a fake config (e.g. 1-second JWT expiry to exercise
//      refresh flows) without editing source files.
//   2. The dependency graph is *complete*: every collaborator a service
//      needs — repos AND config — is visible in its constructor. Nothing
//      sneaks in via `import` side-effects.
//
// SOLID NOTE — Dependency Inversion applied to plain values:
// Services don't depend on this concrete config object; they depend on
// AUTH_CONFIG_TOKEN (the abstraction). Same DIP principle as repositories,
// only the "concrete" thing here is data rather than code.
// =============================================================================

export const authConfig = {
  accessSecret:  process.env.JWT_ACCESS_SECRET  ?? 'dev-access-secret-CHANGE-IN-PRODUCTION',
  refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-CHANGE-IN-PRODUCTION',
  accessExpiry:  '15m' as const,
  refreshExpiry: '7d'  as const,
  bcryptRounds:  12,
} as const;

export type AuthConfig = typeof authConfig;
