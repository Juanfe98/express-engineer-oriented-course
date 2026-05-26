# Module 06: Authentication & Authorization

## Authentication vs Authorization

These are often confused but they're separate concerns:

| | Authentication | Authorization |
|--|----------------|---------------|
| Question | "Who are you?" | "What are you allowed to do?" |
| Mechanism | JWT verification | Role/permission check |
| Middleware | `authenticate` | `authorize('admin')` |
| Error | 401 Unauthorized | 403 Forbidden |

Authentication happens first. Authorization requires authentication.

---

## JWT — JSON Web Tokens

A JWT is three base64url-encoded JSON objects joined by dots:

```
eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOiIxIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNjAwMDAwMDAwLCJleHAiOjE2MDAwMDkwMDB9.SIG
│──────────────────────│───────────────────────────────────────────────────────────────────│────│
         Header                              Payload                                    Signature
```

**Header** — algorithm used:
```json
{ "alg": "HS256", "typ": "JWT" }
```

**Payload** — claims (your data):
```json
{
  "userId": "1",
  "role": "admin",
  "iat": 1600000000,   // issued at (Unix timestamp)
  "exp": 1600009000    // expires at (Unix timestamp)
}
```

**Signature** — `HMAC_SHA256(base64(header) + '.' + base64(payload), secret)`

The signature makes the token tamper-proof. If someone changes the payload, the signature won't match.

> **JWTs are not encrypted — only signed.** Anyone can decode the payload by base64-decoding it. Never put sensitive data (passwords, PII, secrets) in a JWT.

---

## Access Token + Refresh Token Pattern

Single long-lived tokens are a security risk. If stolen, they're valid until expiry. The two-token pattern limits the blast radius:

```
Access Token:
  - Short-lived (15 minutes)
  - Stateless — verified by signature alone, no DB lookup
  - Sent on every API request in Authorization header
  - If stolen, only valid for 15 minutes

Refresh Token:
  - Long-lived (7 days)
  - Stateful — stored server-side, can be revoked instantly
  - Sent only to POST /auth/refresh
  - Used to get a new access token when current one expires
```

```
Login flow:
  POST /auth/login
  → server returns { accessToken (15min), refreshToken (7d) }

API call flow:
  GET /api/v1/tasks
  Authorization: Bearer <accessToken>
  → server verifies signature only (no DB hit)

Token refresh flow (when access token expires):
  POST /auth/refresh
  body: { refreshToken }
  → server checks refresh token exists in DB + verifies signature
  → revokes old refresh token
  → returns new { accessToken, refreshToken }  ← TOKEN ROTATION

Logout flow:
  POST /auth/logout
  Authorization: Bearer <accessToken>
  body: { refreshToken }
  → server revokes refresh token from DB
  → client discards access token from memory
```

---

## Token Rotation

When refreshing, always issue a **new refresh token** and revoke the old one:

```javascript
// Refresh token rotation:
const refresh = (oldRefreshToken) => {
  // 1. Check it's in our store (not revoked)
  if (!tokensRepo.exists(oldRefreshToken)) throw new UnauthorizedError('...');

  // 2. Verify it's cryptographically valid
  const payload = jwt.verify(oldRefreshToken, config.refreshSecret);

  // 3. Revoke the OLD token immediately
  tokensRepo.revoke(oldRefreshToken);

  // 4. Issue a brand NEW pair
  return generateTokenPair(user);
};
```

**Why rotation matters (Refresh Token Reuse Detection):**
If an attacker steals a refresh token and uses it before the legitimate user, the next time the legitimate user refreshes, their token is already revoked → they get 401 → they know they've been compromised.

---

## Password Hashing — bcrypt

Never store plaintext passwords. Use bcrypt:

```javascript
import bcrypt from 'bcryptjs';

// Hashing — slow by design (cost factor 12 = 2^12 iterations)
const hash = await bcrypt.hash('userPassword123', 12);
// → '$2a$12$...' (60-character string)

// Verification — safe against timing attacks
const valid = await bcrypt.compare('userPassword123', hash);
// → true or false
```

**Why bcrypt?**
- **Adaptive** — increase the cost factor as hardware gets faster
- **Salted** — the salt is built into the hash, prevents rainbow table attacks
- **Slow** — ~100ms per hash at cost 12. Brute force becomes infeasible.

**Cost factor guideline:** Use 10-12 for most web apps. At 12, ~250ms on modern hardware. Too high and login becomes noticeably slow.

---

## The `authenticate` Middleware

```javascript
export const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing or malformed Authorization header');
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, authConfig.accessSecret);
    req.user = { userId: payload.userId, role: payload.role };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Access token has expired — use /auth/refresh');
    }
    throw new UnauthorizedError('Invalid access token');
  }
};
```

Key point: `jwt.verify()` does THREE things:
1. Validates the signature (token not tampered)
2. Checks expiry (`exp` claim)
3. Returns the decoded payload

If ANY check fails, it throws. Catch it and translate to 401.

---

## RBAC — Role-Based Access Control

The `authorize` middleware takes a list of allowed roles and checks `req.user.role`:

```javascript
export const authorize = (...allowedRoles) => (req, res, next) => {
  if (!allowedRoles.includes(req.user.role)) {
    throw new ForbiddenError(
      `Role '${req.user.role}' is not authorized for this action. Required: ${allowedRoles.join(' or ')}`
    );
  }
  next();
};
```

Usage in routes — composable:

```javascript
// Anyone authenticated can read tasks
router.get('/', authenticate, ctrl.getAll);

// Only admins can delete tasks
router.delete('/:taskId', authenticate, authorize('admin'), ctrl.remove);

// Multiple roles allowed
router.patch('/:taskId', authenticate, authorize('admin', 'manager'), ctrl.update);
```

Because `authenticate` runs first and sets `req.user`, `authorize` only needs to check the role — clean separation.

---

## What Goes in the JWT Payload

```javascript
// ✅ Safe to include — non-sensitive, needed for auth decisions
{
  userId: '123',       // to fetch user if needed
  role: 'admin',       // for RBAC checks (avoids DB lookup per request)
  email: 'alice@x.com' // if your app needs it client-side
}

// ❌ Never include
{
  password: '...',     // obviously never
  creditCard: '...',   // sensitive PII
  secretKey: '...',    // secrets
}
```

Include the minimum needed. JWTs grow as you add claims — and they're sent on every request.

---

## Security Considerations

| Risk | Mitigation |
|------|-----------|
| Token theft from localStorage | Store access token in memory, refresh token in HttpOnly cookie |
| Long-lived stolen token | Short access token expiry (15min) |
| Refresh token theft | Refresh token rotation — reuse triggers revocation |
| Weak secret | Use crypto-random 256-bit secrets, store in env vars |
| JWT algorithm confusion | Specify `algorithms: ['HS256']` in `jwt.verify()` options |
| Timing attacks | Use `bcrypt.compare()` — constant-time comparison |

---

## Running Module 06

```bash
npm run m06
```

```bash
# Register a new user
curl -X POST http://localhost:3006/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Charlie","email":"charlie@example.com","password":"secure1234"}'

# Login with seeded admin
curl -X POST http://localhost:3006/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"admin1234"}'

# Save the tokens:
# ACCESS_TOKEN=<accessToken from response>
# REFRESH_TOKEN=<refreshToken from response>

# Access protected route
curl http://localhost:3006/api/v1/tasks \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Admin-only: delete (works with Alice's admin token)
curl -X DELETE "http://localhost:3006/api/v1/tasks/1" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Login as Bob (member role) — delete should fail with 403
BOB_TOKEN=$(curl -s -X POST http://localhost:3006/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"bob@example.com","password":"member1234"}' | node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).accessToken))")

curl -X DELETE "http://localhost:3006/api/v1/tasks/2" \
  -H "Authorization: Bearer $BOB_TOKEN"
# → 403 Forbidden (member cannot delete)

# Refresh tokens
curl -X POST http://localhost:3006/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}"

# Logout
curl -X POST http://localhost:3006/auth/logout \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}"

# Wrong password → 401
curl -X POST http://localhost:3006/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"wrongpassword"}'

# No token → 401
curl http://localhost:3006/api/v1/tasks
```

---

## SR Interview Questions — Module 06

---

### Q1: Why use access token + refresh token instead of a single long-lived token?

**Answer:**

A single long-lived token is a security liability — if stolen, the attacker has access until it expires. You'd have to either accept the risk or build a token revocation system, which eliminates the stateless benefit.

The two-token pattern makes the tradeoff explicit:
- Access token is stateless and fast to verify (no DB lookup) but short-lived (15 min). Stolen access token window is tiny.
- Refresh token is long-lived but stateful (stored server-side). It can be revoked instantly (logout, breach detection). It's sent infrequently (only to /auth/refresh), reducing exposure.

Net result: you get the performance of stateless verification for 99.9% of requests, plus the ability to revoke sessions when needed.

---

### Q2: What is refresh token rotation and why does it matter?

**Answer:**

Token rotation means each refresh request revokes the old refresh token and issues a completely new one. This enables **reuse detection**:

If an attacker steals refresh token A and uses it, the server revokes A and issues B to the attacker. When the legitimate user later tries to refresh with A (already revoked), they get 401. The system detects a potential breach, and you can revoke all tokens for that user.

Without rotation, a stolen refresh token is valid for its full 7-day lifetime even after the legitimate user logs out, because logout only revokes the token the user has (their copy), not the attacker's copy.

---

### Q3: What should and shouldn't be stored in a JWT payload?

**Answer:**

**Safe to include:** User ID (to fetch user if needed), role (for RBAC without DB lookup), non-sensitive identifiers. Include minimum needed — each claim is sent on every request.

**Never include:** Password hashes, raw passwords, credit card numbers, SSNs, secrets, API keys, or any PII beyond what's necessary.

**Why:** JWTs are base64-encoded, not encrypted. Anyone intercepting the token (or decoding it without a secret) can read the payload. The signature prevents tampering but doesn't provide confidentiality.

---

### Q4: What's the difference between 401 Unauthorized and 403 Forbidden?

**Answer:**

- **401 Unauthorized** (badly named — should be "Unauthenticated"): the request lacks valid credentials. The client hasn't proven who they are. Response should include `WWW-Authenticate` hint. Fix: log in, get a token.

- **403 Forbidden**: the client IS authenticated (we know who they are) but they're not allowed to do this. The role doesn't permit it. Fix: escalate privileges or don't.

Example: Alice (admin) calls `DELETE /tasks/1` → 204. Bob (member) calls `DELETE /tasks/1` → 403. Anonymous user calls `GET /tasks` → 401.

---

### Q5: What is RBAC and how does it differ from ABAC?

**Answer:**

**RBAC (Role-Based Access Control):** Permissions are attached to roles, users are assigned roles. "Admins can delete. Members can read and create." Simple, predictable, scales well for most applications. What we implemented in this module.

**ABAC (Attribute-Based Access Control):** Permissions depend on attributes of the subject (user), resource, and environment. "A user can edit a task if they created it OR if they're an admin OR if the task is in their department." More expressive but significantly more complex to implement and audit.

Choose RBAC when: roles map cleanly to permission sets. Choose ABAC when: access depends on relationships between entities (ownership, department, context). Most startups start with RBAC and add ABAC for specific features as needed.

---

*Next: Module 07 — Repository Pattern (swap in-memory store for a real database)*
