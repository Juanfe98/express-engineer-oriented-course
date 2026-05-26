// =============================================================================
// INPUT SANITIZATION — Why Zod is enough for this API
// =============================================================================
// OWASP defines two defences against injection:
//   1. Parameterized queries / prepared statements  ← handles SQL injection
//   2. Input validation / allow-listing             ← handles XSS, command injection
//
// In this architecture, Zod already provides #2:
//   - z.string() rejects non-strings
//   - z.string().trim() strips leading/trailing whitespace during parse
//   - z.string().max(N) limits length — prevents buffer-related attacks
//   - z.enum(['todo','in-progress','done']) allows ONLY known values
//   - z.coerce.number().int().positive() rejects anything that isn't a safe integer
//   - req.validated.body — downstream code only ever sees parsed, validated data
//
// The validate() middleware from Module 05 runs BEFORE controllers.
// Controllers only receive req.validated — never raw req.body.
// So malformed or malicious input never reaches business logic or the database.
//
// WHEN YOU DO NEED A SANITIZATION LIBRARY:
//   - You render user input as HTML (use DOMPurify on client, or sanitize-html on server)
//   - You accept rich text / markdown (use marked + sanitize-html)
//   - You pass user input to a shell command (use shellescape — or better: never do this)
//   - You interpolate user input into a regex (escape-string-regexp)
//
// This API returns JSON. There is no HTML rendering server-side.
// XSS attacks require a browser to execute injected script — JSON APIs don't render HTML.
// =============================================================================

// ─── Request ID middleware ─────────────────────────────────────────────────────
// Useful for correlating logs. Added here since Module 08 is the observability
// foundation before Module 09 (Logging with Pino).
import { randomUUID } from 'crypto';

export const requestId = (req, res, next) => {
  const id = req.headers['x-request-id'] ?? randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
};
