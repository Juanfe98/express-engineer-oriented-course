// =============================================================================
// MODULE 15: TypeScript — Composition Root & Entry Point
// =============================================================================
// Run:  npm run m15
// Type-check: npm run typecheck
//
// What this module adds vs Module 10 (the JS equivalent):
//   1. tsconfig.json          — strict TypeScript config for Node.js ESM
//   2. types/express.d.ts     — module augmentation: req.user, req.id, req.validated
//   3. repositories/types.ts  — domain types + repository interfaces
//   4. z.infer<>              — Zod schemas ARE the types (no manual duplication)
//   5. RequestHandler types   — typed middleware signatures
//   6. unknown in catch       — correct error narrowing, no silent `any`
//   7. ReturnType<typeof fn>  — derive service types from factory functions
//   8. Strict null checks     — Task | null forces callers to handle missing data
//
// The composition root is identical in structure to Module 10 —
// TypeScript adds safety, not complexity.
// =============================================================================

import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3015;

const app = createApp();

app.listen(PORT, () => {
  console.log(`[module-15] TypeScript server running → http://localhost:${PORT}`);
  console.log('');
  console.log('Endpoints:');
  console.log('  POST   /auth/register');
  console.log('  POST   /auth/login');
  console.log('  POST   /auth/refresh');
  console.log('  POST   /auth/logout');
  console.log('  GET    /api/v1/tasks');
  console.log('  POST   /api/v1/tasks');
  console.log('  GET    /api/v1/tasks/:taskId');
  console.log('  PATCH  /api/v1/tasks/:taskId');
  console.log('  DELETE /api/v1/tasks/:taskId');
  console.log('');
  console.log('Seeded accounts:');
  console.log('  alice@example.com / admin1234  (admin)');
  console.log('  bob@example.com   / member1234 (member)');
});
