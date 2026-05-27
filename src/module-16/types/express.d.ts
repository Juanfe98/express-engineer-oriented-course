// =============================================================================
// MODULE 16: Express Request augmentation (same as module-15)
// =============================================================================
// Ambient .d.ts file — no imports/exports so it merges into the global
// `Express` namespace. Adds the three properties our middleware sets on
// every request: id, user, validated.
// =============================================================================

declare namespace Express {
  interface Request {
    /** UUID set by requestId middleware on every inbound request. */
    id: string;

    /** Set by authenticate middleware after JWT verification. */
    user?: {
      userId: string;
      role: 'admin' | 'member';
    };

    /** Set by validate(schema) middleware after Zod parsing succeeds. */
    validated?: unknown;
  }
}
