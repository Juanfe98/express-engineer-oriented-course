// Auth configuration.
// In production: these secrets come from environment variables (never hardcode).
// Use crypto-random 256-bit values: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
//
// accessExpiry: short — if stolen, window is tiny
// refreshExpiry: long — but stored server-side so it can be revoked

export const authConfig = {
  accessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-CHANGE-IN-PRODUCTION',
  refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-CHANGE-IN-PRODUCTION',
  accessExpiry: '15m',   // access token lives 15 minutes
  refreshExpiry: '7d',   // refresh token lives 7 days
  bcryptRounds: 12,      // 2^12 = 4096 bcrypt iterations (~100-250ms — intentionally slow)
};
