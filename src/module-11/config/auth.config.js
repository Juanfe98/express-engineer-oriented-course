// Auth configuration — secrets loaded from environment variables.
// Run:  node --env-file=.env src/module-08/index.js
// Or:   JWT_ACCESS_SECRET=xxx node src/module-08/index.js
//
// Never hardcode secrets. If the secret is in source control, it's already leaked.
// Generate production secrets:
//   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

export const authConfig = {
  accessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-CHANGE-IN-PRODUCTION',
  refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-CHANGE-IN-PRODUCTION',
  accessExpiry: '15m',
  refreshExpiry: '7d',
  bcryptRounds: 12,
};
