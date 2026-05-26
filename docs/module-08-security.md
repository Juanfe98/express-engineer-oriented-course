# Module 08 — Security

## What This Module Adds

Module 07 had `helmet()` and `cors()` with defaults — good start, but not production-ready.  
Module 08 configures each security layer explicitly and explains the *why* behind every decision.

```
New files:
  config/env.js            ← env var validation + startup crash
  config/cors.config.js    ← origin allowlist
  middleware/rateLimiter.js ← global + auth + write limiters
  middleware/helmetConfig.js ← security headers deep-dive
  middleware/sanitize.js    ← requestId + sanitization explanation
```

---

## 1. Environment Variables

### The Pattern

```js
// config/env.js
export function validateEnv() {
  if (process.env.NODE_ENV !== 'production') return;

  const missing = REQUIRED_IN_PRODUCTION.filter(key => !process.env[key]);
  if (missing.length > 0) {
    console.error('[FATAL] Missing required environment variables:', missing);
    process.exit(1);  // crash immediately — misconfigured server must not start
  }
}
```

**Fail fast**: crash on startup with a clear message rather than fail silently mid-request.

### Node 20+ — No `dotenv` Package Needed

```bash
# Load .env file natively (Node >= 20.6)
node --env-file=.env src/module-08/index.js

# Or with nodemon:
nodemon --env-file=.env src/module-08/index.js
```

### Why Not `dotenv`?

`dotenv` does the same thing — reads a file, populates `process.env`. Node 20+ does it natively.  
If you're on Node < 20, add `import 'dotenv/config'` as the **first line** of `index.js`.

### Security Rules for Env Vars

| Rule | Why |
|------|-----|
| Never commit `.env` | Secrets in git = secrets leaked forever (git history is permanent) |
| Add `.env` to `.gitignore` immediately | Before the first commit of the project |
| Never `console.log(process.env)` | Stdout logs are often shipped to third-party services |
| Extract what you need into named constants | `process.env.JWT_SECRET` scattered everywhere is hard to audit |
| Use a secrets manager in production | AWS Secrets Manager, HashiCorp Vault, GCP Secret Manager |

### Generate Cryptographic Secrets

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# → b3f1a9c2e4d0...  (256-bit random value)
```

---

## 2. Security Headers — Helmet

### What `helmet()` Does

Sets ~15 HTTP response headers. Each one defends against a specific browser attack.

```js
app.use(helmet(helmetOptions));
```

### The Headers That Matter Most

| Header | Default | Attack Prevented |
|--------|---------|-----------------|
| `Content-Security-Policy` | strict | XSS — blocks inline `<script>` and `eval()` |
| `Strict-Transport-Security` | 180 days | Downgrade attacks — forces HTTPS forever |
| `X-Frame-Options` | SAMEORIGIN | Clickjacking — blocks `<iframe>` embedding |
| `X-Content-Type-Options` | nosniff | MIME sniffing — browser won't guess content type |
| `Referrer-Policy` | no-referrer | Data leakage — hides URL from Referer header |
| `Permissions-Policy` | restrictive | Limits camera/mic/geo APIs even if XSS fires |
| `X-Powered-By` | **removed** | Fingerprinting — hides "Express" from attackers |

### SR Interview Insight: HSTS

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

Once a browser receives this header, it will **never** send HTTP to your domain for 1 year — even if the user types `http://`. This is enforced client-side. Consequence: if you ever lose your TLS cert and serve HTTP, users are locked out until max-age expires.

### Interview Question: "What does CSP actually protect against?"

CSP prevents Cross-Site Scripting (XSS) by telling browsers which script sources are trusted.  
Without CSP: an attacker who injects `<script>alert(document.cookie)</script>` gets it executed.  
With `script-src: 'self'`: only scripts from your own origin execute. Inline scripts are blocked.  
For APIs that return JSON (not HTML), CSP is defence-in-depth — the real XSS risk is in the frontend.

---

## 3. CORS — Production Configuration

### The Problem with `cors()` (No Options)

```js
app.use(cors()); // ← allows ALL origins
```

This means `evil.com` can make cross-origin requests to your API using your users' credentials (cookies/tokens stored in the browser). This enables CSRF-style attacks.

### The Fix — Origin Allowlist

```js
const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'https://app.yourdomain.com',
]);

export const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // allow non-browser requests
    if (ALLOWED_ORIGINS.has(origin)) callback(null, true);
    else callback(new Error(`CORS: origin '${origin}' not allowed`));
  },
  credentials: true,   // allow Authorization header in cross-origin requests
  maxAge: 7200,         // cache preflight for 2 hours
};
```

### How CORS Actually Works

```
1. Browser sends:   OPTIONS /api/v1/tasks
                    Origin: https://evil.com

2. Server responds: Access-Control-Allow-Origin: https://app.yourdomain.com
                    (not evil.com — so browser blocks the response)

3. Browser blocks the response — the actual request never completes
```

**Key insight**: CORS is enforced by the **browser**, not the server. `curl` and Postman ignore CORS headers entirely. CORS protects your *users*, not your API endpoints. Rate limiting and auth protect the API.

### `!origin` — Why Allow Requests With No Origin?

Requests without an `Origin` header come from:
- Mobile apps
- curl / Postman / server-to-server
- Same-origin requests

These are not cross-origin browser requests — CORS doesn't apply to them.

---

## 4. Rate Limiting

### Three Limiters, Three Purposes

```
globalLimiter   100 req/min/IP   All routes (except /health)
writeLimiter     30 writes/min/IP POST/PATCH/DELETE /api/v1/tasks
authLimiter      10 attempts/15min/IP POST /auth/login, /register, /refresh
```

### Why Different Limits?

- **Login endpoint**: brute-force target. 10 attempts per 15 minutes = attacker tries 10 passwords, then waits. With bcrypt taking ~100ms, this limits throughput further.
- **Write endpoints**: prevent bulk data poisoning (spam task creation, mass updates).
- **Global**: backstop against runaway clients, scrapers, or DDoS from a single IP.

### The Rate Limit Headers (RFC 6585 / draft-7)

```
RateLimit-Limit: 100
RateLimit-Remaining: 87
RateLimit-Reset: 1716652800
```

Clients use these to implement backoff. Without them, clients have to guess when to retry.

### SR Interview: Why In-Memory Store Is Wrong for Production

```
Pod 1: client makes 99 requests → counter = 99, not yet limited
Pod 2: client makes 100 more requests → counter = 100 on Pod 2, limited there
Result: client sent 199 requests before hitting any limit
```

In production with multiple server instances: use Redis store.

```js
import RedisStore from 'rate-limit-redis';

const limiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.sendCommand(args),
  }),
  // ...
});
```

### Where to Apply Limiters

```js
// Global — on the app, before routes
app.use(globalLimiter);

// Auth — in the route file, on specific endpoints
router.post('/login', authLimiter, validate(loginSchema), authController.login);

// Write — inline before router
app.use('/api/v1/tasks', (req, res, next) => {
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    return writeLimiter(req, res, next);
  }
  next();
});
```

---

## 5. Input Sanitization — Why Zod Is Enough

### The OWASP Injection Defences

1. **Parameterized queries** — handles SQL injection (Module 07: better-sqlite3 prepared statements)
2. **Input validation / allow-listing** — handles XSS, command injection

Zod provides #2 at the schema layer:

```js
// This schema does all the sanitization you need for this API:
const createTaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(200),   // trim + length bound
    status: z.enum(['todo', 'in-progress', 'done']), // strict allow-list
    priority: z.enum(['low', 'medium', 'high']),
    assignedTo: z.number().int().positive().optional(),
  }),
});
```

`z.enum()` is allow-listing — only known values pass. Everything else is rejected at the middleware layer before the controller ever sees it.

### When You DO Need a Sanitization Library

| Situation | Library |
|-----------|---------|
| Server renders user input as HTML | `sanitize-html` |
| Accepting rich text / markdown | `marked` + `sanitize-html` |
| Passing input to a shell command | Don't. Use parameterized child_process or avoid entirely |
| Regex from user input | `escape-string-regexp` |

This API returns JSON — no server-side HTML rendering. XSS requires a browser to execute injected script. JSON APIs don't render HTML, so XSS risk here is the frontend's concern.

---

## 6. OWASP Top 10 — Express Context

| # | Risk | How This API Addresses It |
|---|------|--------------------------|
| A01 | Broken Access Control | `authenticate` + `authorize('admin')` middleware on every protected route |
| A02 | Cryptographic Failures | bcrypt for passwords, JWT HS256 with random 256-bit secrets, HTTPS via HSTS |
| A03 | Injection | Zod allow-listing + prepared statements (SQLite module) |
| A04 | Insecure Design | Layered architecture — business rules in service, not controllers |
| A05 | Security Misconfiguration | helmet headers, CORS allowlist, validateEnv() crash-on-startup |
| A06 | Vulnerable Components | `npm audit` — run regularly |
| A07 | Auth Failures | bcrypt, JWT expiry, refresh rotation, rate limiting on login |
| A08 | Software Integrity Failures | Package lock files, `npm ci` in CI, don't install from unknown sources |
| A09 | Logging Failures | requestId on every response (Module 09 adds Pino structured logging) |
| A10 | Server-Side Request Forgery | Not fetching URLs from user input in this API — but validate/allowlist if you do |

---

## Request ID Pattern

```
X-Request-Id: a1b2c3d4-...   (in every response)
```

Every response carries a UUID tied to the request. When a bug is reported:  
1. User gives you the request ID  
2. You grep logs for that ID  
3. You see the full request/response/error trace  

This is the foundation for Module 09's structured logging with Pino.

---

## Security Layer Ordering in `index.js`

```js
app.use(helmet(helmetOptions));  // headers — first, always
app.use(cors(corsOptions));       // CORS — before routes, after helmet
app.use(requestId);               // ID — before logger
app.use(morgan('dev'));            // logger
app.use(express.json());          // body parser
app.use(globalLimiter);           // rate limit — after body parse, before routes
// ... routes
```

**Why this order?**
- `helmet` before everything — headers should be on every response including errors
- `cors` before rate limiting — preflight OPTIONS shouldn't consume rate limit quota
- `requestId` before logger — logger can include the ID in output
- `express.json()` before rate limiting is fine — limiter doesn't need the body
- Rate limiter before routes — reject overloaded clients before touching business logic

---

## SR Interview Questions

**Q: Why not just use `cors()` with no options?**  
A: It sets `Access-Control-Allow-Origin: *`, which allows any origin. An attacker's page can then make cross-origin requests using the user's auth credentials stored in the browser. The allowlist restricts which origins the browser will share credentials with.

**Q: Where should rate limiters live — global middleware or route-level?**  
A: Both. Global limiter as backstop on `app.use()`. Stricter route-specific limiters (login, write operations) applied at the route layer. This gives you defence in depth without over-engineering.

**Q: What's the difference between authentication rate limiting and API rate limiting?**  
A: Auth limiting protects against brute-force credential attacks — tight window, few attempts (10/15min). API limiting protects against DoS and abuse — generous window, more attempts (100/min). They serve different threat models.

**Q: How does HSTS prevent downgrade attacks?**  
A: After the first HTTPS response with the HSTS header, the browser caches the policy. On subsequent visits it upgrades `http://` to `https://` before sending the request — the plaintext request never leaves the device. An attacker intercepting traffic between the user and a router cannot strip TLS.

**Q: Why is the in-memory rate limit store wrong for production?**  
A: Each server instance has its own counter. With N instances, a client can make N × limit requests before any single instance fires. Use a shared store (Redis) so all instances share one counter per client IP.
