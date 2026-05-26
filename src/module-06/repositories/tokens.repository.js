// Refresh token store — tracks which refresh tokens are currently valid.
//
// In production: use Redis (TTL built-in, horizontally scalable) or a DB table.
// In-memory here means tokens reset on server restart — fine for learning.
//
// Why server-side storage for refresh tokens?
//   Access tokens are stateless (verified by signature alone).
//   Refresh tokens MUST be stateful — we need to revoke them on logout
//   or when rotation detects a reuse attack.

const validTokens = new Set();

// Save a newly issued refresh token
export const save = (token) => validTokens.add(token);

// Check if a token is in the valid set
export const exists = (token) => validTokens.has(token);

// Revoke a specific token (logout, rotation)
export const revoke = (token) => validTokens.delete(token);

// Revoke ALL tokens — useful for "log out everywhere" or breach response
export const revokeAll = () => validTokens.clear();
