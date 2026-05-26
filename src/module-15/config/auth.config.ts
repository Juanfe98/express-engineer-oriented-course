// =============================================================================
// MODULE 15: Auth Configuration
// =============================================================================
// TS PATTERN: `as const` — narrows string to literal type.
//
// Without `as const`:  accessExpiry: string
// With    `as const`:  accessExpiry: '15m'
//
// This matters when passing to jwt.sign() — some overloads require
// the literal type. Also documents the intent: this value is never changed.
// =============================================================================

export const authConfig = {
  accessSecret:  process.env.JWT_ACCESS_SECRET  ?? 'dev-access-secret-CHANGE-IN-PRODUCTION',
  refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-CHANGE-IN-PRODUCTION',
  accessExpiry:  '15m'  as const,
  refreshExpiry: '7d'   as const,
  bcryptRounds:  12,
} as const;

// TS PATTERN: `typeof` to derive a type from a value.
// Any code that needs to type a reference to authConfig can use this.
export type AuthConfig = typeof authConfig;
