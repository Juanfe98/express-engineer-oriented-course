// =============================================================================
// MODULE 16: TypeDI Composition Root — Entry Point
// =============================================================================
// Run:        npm run m16
// Type-check: npm run typecheck:m16
//
// What this module adds on top of module-15:
//
//   1. typedi              — runtime container with constructor injection
//   2. reflect-metadata    — required by TypeDI to read TS param types
//   3. @Service / @Inject  — class decorators replace factory functions
//   4. Token<T>            — interface-based DI for repositories & config
//   5. Composition Root    — one file owns all concrete-binding decisions
//
// The DESIGN principles this implementation exercises:
//
//   • SRP   — each class has one reason to change
//   • OCP   — extend by adding new @Service classes, not editing old ones
//   • LSP   — repository implementations are interchangeable via Token
//   • ISP   — interfaces are narrow; consumers depend only on what they use
//   • DIP   — high-level modules (services) depend on abstractions (Tokens)
//   • IoC   — the container owns object lifecycles, not the consumers
//   • Composition over inheritance — collaborators are injected, not extended
//   • Explicit dependencies — every collaborator is named in the constructor
//   • Separation of concerns — HTTP / business / storage stay in their lanes
// =============================================================================

// MUST be the very first import in the application. reflect-metadata patches
// the global Reflect object so TS-emitted `design:paramtypes` is readable
// at runtime. Without it, TypeDI cannot resolve constructor parameter types.
import 'reflect-metadata';

import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3016;

const app = createApp();

app.listen(PORT, () => {
  console.log(`[module-16] TypeDI server running → http://localhost:${PORT}`);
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
