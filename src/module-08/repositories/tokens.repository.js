// Refresh token store — always in-memory (would be Redis in production).
// Not a candidate for SQLite because refresh tokens should have TTL
// and need fast O(1) lookup — Redis is the production choice.

export const makeTokensRepository = () => {
  const validTokens = new Set();

  return {
    save:      (token) => validTokens.add(token),
    exists:    (token) => validTokens.has(token),
    revoke:    (token) => validTokens.delete(token),
    revokeAll: ()      => validTokens.clear(),
  };
};
