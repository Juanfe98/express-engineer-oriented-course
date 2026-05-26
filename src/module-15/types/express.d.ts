// =============================================================================
// MODULE 15: Express Module Augmentation
// =============================================================================
// TS PATTERN: Module augmentation — extend a third-party type without forking it.
//
// Express defines Request in the `Express` global namespace so that middleware
// authors can add properties to it. This file merges our properties in.
//
// WHY THIS FILE HAS NO IMPORTS:
//   A .d.ts file with no import/export is "ambient" — TypeScript merges it into
//   the global scope automatically. If we added an import, this file would become
//   a module and the `declare namespace` would be local to it, breaking the merge.
//   Trade-off: we can't reference our own types directly here; we inline them.
//
// HOW TO VERIFY IT WORKS:
//   In any middleware, type `req.` and IntelliSense shows `id`, `user`, `validated`.
//   Without this file, TypeScript would error: "Property 'user' does not exist on Request".
// =============================================================================

declare namespace Express {
  interface Request {
    /** UUID set by requestId middleware on every inbound request. */
    id: string;

    /**
     * Set by `authenticate` middleware after successful JWT verification.
     * Optional because unauthenticated routes never set it.
     */
    user?: {
      userId: string;
      role: 'admin' | 'member';
    };

    /**
     * Set by `validate(schema)` middleware after Zod parsing succeeds.
     * Typed as `unknown` here — callers cast to the correct type:
     *   const body = req.validated as CreateTaskInput;
     * This is intentional: the validate middleware is generic and doesn't
     * know which schema was used. The controller knows.
     */
    validated?: unknown;
  }
}
