# Module 02: Middleware Deep Dive

## What is Middleware?

Middleware is any function with this signature:

```javascript
(req, res, next) => void
```

That's it. It's a function that has access to the request (`req`), the response (`res`), and a `next` function that passes control to the next middleware in the chain.

Every route handler you've written is middleware. The difference between a "middleware" and a "route handler" is only conceptual: middleware passes control on via `next()`, a route handler sends a response and terminates the chain.

---

## The Middleware Pipeline

This is the most important mental model in Express:

```
Incoming HTTP Request
       │
       ▼
┌─────────────────────────────────────────────────────────────────┐
│                        Express Pipeline                         │
│                                                                 │
│  requestLogger ──next()──▶ express.json() ──next()──▶ ...      │
│       │                                                         │
│  (logs request)      (parses body)                              │
│                                                                 │
│  ... ──next()──▶ authCheck ──next()──▶ routeHandler            │
│                      │                      │                   │
│               (validates token)      (sends response)          │
└─────────────────────────────────────────────────────────────────┘
       │
       ▼
HTTP Response sent to client
```

Each middleware can:
1. **Execute any code** — log, validate, transform
2. **Modify `req` or `res`** — add properties, set headers
3. **End the pipeline** — call `res.json()`, `res.send()`, etc.
4. **Pass control** — call `next()` to move to the next middleware
5. **Skip to error handler** — call `next(err)` with an error argument

> **The golden rule:** Every middleware must either **send a response** or **call `next()`**. If you do neither, the request hangs indefinitely.

---

## The `next` Function

`next` is how you hand control to the next middleware. It comes in two forms:

```javascript
// Form 1: next() — continue to next middleware/route normally
next();

// Form 2: next(err) — skip ALL regular middleware, jump to error handler
// Pass any truthy value: Error instance, string, object
next(new Error('Something went wrong'));
next('string error'); // works but Error instances are better
```

The jump to error handler only happens if the argument is truthy:

```javascript
next();          // continue normally
next(null);      // continue normally (null is falsy)
next(undefined); // continue normally
next(0);         // continue normally (0 is falsy)
next(new Error('fail')); // jump to error handler ✅
next('fail');            // jump to error handler ✅
```

---

## Custom Middleware Examples

### Request Timer

```javascript
const requestTimer = (req, res, next) => {
  req.startTime = Date.now(); // attach data to req — available to all downstream middleware

  res.on('finish', () => {
    // res 'finish' fires after the response is sent
    const duration = Date.now() - req.startTime;
    console.log(`${req.method} ${req.path} → ${res.statusCode} [${duration}ms]`);
  });

  next(); // must call next() or the request hangs
};
```

### Request Logger

```javascript
const requestLogger = (req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
};
```

### Attaching Data to `req`

A common pattern: middleware fetches something and attaches it to `req` for downstream handlers:

```javascript
const attachRequestId = (req, res, next) => {
  // Generate a unique ID for this request — useful for log correlation
  req.id = crypto.randomUUID();
  res.set('X-Request-Id', req.id); // also send it back in the response
  next();
};

// Downstream route handlers can now use req.id
app.get('/users', (req, res) => {
  console.log(`[${req.id}] Handling /users`);
  res.json({ requestId: req.id });
});
```

### Auth Check Middleware

```javascript
const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    // Stop the pipeline, send 401 — do NOT call next()
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  const token = authHeader.slice(7); // remove 'Bearer '

  // In Module 06 we'll verify JWTs. For now, simulate.
  if (token !== 'valid-token') {
    return res.status(401).json({ error: 'Invalid token' });
  }

  // Attach user to req — available to all downstream handlers
  req.user = { id: '1', name: 'Alice', role: 'admin' };
  next();
};
```

---

## Middleware Ordering — This Matters

Express processes middleware in the order it's registered. Wrong order = wrong behavior.

```javascript
// ❌ Wrong: JSON parser registered AFTER routes that need req.body
app.post('/users', (req, res) => {
  console.log(req.body); // undefined! Parser not registered yet
  res.json(req.body);
});
app.use(express.json()); // too late

// ✅ Correct: Register parsers BEFORE routes
app.use(express.json());
app.post('/users', (req, res) => {
  console.log(req.body); // { name: 'Alice' } ✅
  res.json(req.body);
});
```

Another common ordering mistake:

```javascript
// ❌ Wrong: auth check registered after public routes but meant to protect them
app.get('/public', handler);
app.use(requireAuth);        // too late — /public already handled
app.get('/protected', handler);

// ✅ Correct: auth before protected routes
app.get('/public', handler);
app.get('/protected', requireAuth, handler); // per-route auth
// OR
app.use('/api', requireAuth, apiRouter);     // per-router auth
```

---

## Built-in Middleware

Express ships three built-in middleware functions:

```javascript
// 1. express.json() — parses application/json request bodies
app.use(express.json({
  limit: '1mb',    // max body size (default: 100kb)
  strict: true,    // only accept arrays/objects as top-level (default: true)
}));

// 2. express.urlencoded() — parses application/x-www-form-urlencoded
// (HTML form submissions without file uploads)
app.use(express.urlencoded({ extended: true }));
// extended: true  → uses 'qs' library (supports nested objects)
// extended: false → uses 'querystring' (flat key=value only)

// 3. express.static() — serves static files from a directory
app.use(express.static('public'));
// GET /style.css → serves public/style.css
// GET /index.html → serves public/index.html
```

---

## Error-Handling Middleware

Error middleware has exactly **4 parameters** — this is how Express identifies it:

```javascript
// ✅ Error middleware — 4 params: err, req, res, next
const errorHandler = (err, req, res, next) => {
  console.error(err.stack);

  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  res.status(status).json({ error: message });
};

// ❌ This is NOT error middleware — 3 params, treated as regular middleware
const notErrorHandler = (err, req, res) => {
  // Express won't call this when next(err) is called
};
```

> **Why 4 params?** Express checks `fn.length` (the function's declared parameter count) to determine if it's error middleware. You must declare all 4 even if you don't use `next`.

How errors flow to the error handler:

```javascript
// Method 1: Call next(err) manually
app.get('/users/:id', async (req, res, next) => {
  try {
    const user = await findUser(req.params.id);
    if (!user) return next(Object.assign(new Error('User not found'), { status: 404 }));
    res.json(user);
  } catch (err) {
    next(err); // forward to error handler
  }
});

// Method 2 (Express 5 only): Throw in async handler — auto-forwarded
app.get('/users/:id', async (req, res) => {
  const user = await findUser(req.params.id); // if this throws, error handler gets it
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err; // Express 5: caught automatically
  }
  res.json(user);
});
```

Error handler must be registered **last** — after all routes:

```javascript
app.use(express.json());
app.use(requestLogger);

app.get('/users', usersHandler);
app.post('/users', createUserHandler);

// 404 handler — after all routes, before error handler
app.use((req, res, next) => {
  const err = new Error(`Not Found: ${req.method} ${req.path}`);
  err.status = 404;
  next(err);
});

// Error handler — must be last, must have 4 params
app.use(errorHandler);
```

---

## Application-Level vs Router-Level Middleware

```javascript
// Application-level: runs for EVERY request
app.use(requestLogger);

// Application-level scoped to path prefix: runs for requests starting with /api
app.use('/api', apiLogger);

// Router-level: runs only for routes in this router
const router = express.Router();
router.use(requireAuth); // only applies to routes defined on this router
router.get('/profile', handler);
router.put('/profile', handler);

app.use('/user', router);
```

**When to use each:**
- Global logging, security headers, body parsing → application-level
- Auth for a group of routes → router-level on the protected router
- Validation for a specific route → inline middleware on that route

---

## Third-Party Middleware

### morgan — HTTP Request Logger

```javascript
import morgan from 'morgan';

// 'dev' format: GET /users 200 3.456 ms - 42
app.use(morgan('dev'));

// 'combined' format: Apache combined log format — good for production
app.use(morgan('combined'));

// Custom format using tokens
app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));
```

### helmet — Security Headers

```javascript
import helmet from 'helmet';

// Sets ~15 security-related HTTP headers in one call:
// - Content-Security-Policy
// - X-Frame-Options
// - X-Content-Type-Options
// - Strict-Transport-Security
// - Referrer-Policy
// ... and more
app.use(helmet());
```

> Register helmet **first** — before any route — so every response gets security headers.

### cors — Cross-Origin Resource Sharing

```javascript
import cors from 'cors';

// Allow all origins (fine for dev, dangerous for production)
app.use(cors());

// Production: be explicit
app.use(cors({
  origin: ['https://myapp.com', 'https://staging.myapp.com'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true, // allow cookies/auth headers
}));
```

---

## Middleware Composition Pattern

Middleware can be combined into arrays for reuse:

```javascript
const protectedRoute = [requireAuth, logAccess];

app.get('/admin/users', protectedRoute, getAdminUsers);
app.delete('/admin/users/:id', protectedRoute, deleteAdminUser);
```

This is preferable to duplicating `requireAuth, logAccess` on every route.

---

## Common Middleware Mistakes

| Mistake | Result | Fix |
|---------|--------|-----|
| Forgot to call `next()` | Request hangs forever | Always call `next()` or send response |
| Error handler with 3 params | Never called on errors | Add 4th param even if unused |
| Body parser registered after routes | `req.body` is undefined | Register before all routes |
| Calling `next()` after `res.json()` | Headers already sent error | Use `return res.json()` or conditional |
| Async middleware without try/catch (Express 4) | Unhandled promise rejection | Wrap in try/catch + next(err), or use Express 5 |

---

## Running Module 02

```bash
node src/module-02/index.js
```

```bash
# Observe the custom request logger in the terminal
curl http://localhost:3002/

# Test auth middleware — no token
curl http://localhost:3002/protected

# With valid token
curl http://localhost:3002/protected \
  -H "Authorization: Bearer valid-token"

# With invalid token → 401
curl http://localhost:3002/protected \
  -H "Authorization: Bearer bad-token"

# Trigger the error handler
curl http://localhost:3002/error

# 404 for unregistered route
curl http://localhost:3002/does-not-exist

# See middleware order demo
curl http://localhost:3002/order-demo
```

---

## SR Interview Questions — Module 02

---

### Q1: Explain the Express middleware pipeline.

**Answer:**

Middleware is a function `(req, res, next) => void`. When Express receives a request, it walks a registry of middleware/routes in the order they were registered. Each middleware can modify req/res, send a response (ending the pipeline), or call `next()` to pass control to the next item. Calling `next(err)` skips all remaining regular middleware and jumps directly to the first error-handling middleware (a function with 4 params).

The key insight: it's a synchronous walk through an array of functions. Each function is responsible for either terminating the chain or continuing it.

---

### Q2: Why does error-handling middleware need exactly 4 parameters?

**Answer:**

Express identifies error-handling middleware by checking `fn.length` — the number of declared parameters. If a function has exactly 4, Express treats it as an error handler and only invokes it when `next(err)` is called or a promise rejects (Express 5).

The implication: you must declare `(err, req, res, next)` with all 4 params even if you never use `next`. If you write `(err, req, res)`, Express sees 3 params and treats it as regular middleware — errors will never reach it.

---

### Q3: What happens if middleware doesn't call `next()` and doesn't send a response?

**Answer:**

The request hangs. The client waits indefinitely until it times out. Express has no automatic timeout mechanism — that's your responsibility. Common cause: async middleware that throws an error before calling `next()`:

```javascript
// Bug: if findUser throws, next() is never called in Express 4
const authMiddleware = async (req, res, next) => {
  const user = await findUser(token); // throws → next() never called
  req.user = user;
  next();
};

// Fix: try/catch in Express 4
const authMiddleware = async (req, res, next) => {
  try {
    req.user = await findUser(token);
    next();
  } catch (err) {
    next(err);
  }
};
// In Express 5: async errors are auto-forwarded, so just let it throw
```

---

### Q4: What's the difference between `app.use()` and `app.get()`?

**Answer:**

`app.use()` matches **any HTTP method** and any path that **starts with** the given prefix:
- `app.use('/api', handler)` matches `GET /api/users`, `POST /api/orders`, `DELETE /api/users/1`, etc.

`app.get()` matches only **GET** requests and the **exact path**:
- `app.get('/api', handler)` matches only `GET /api` exactly

`app.use()` with no path argument matches every single request — that's why body parsers, loggers, and security middleware use it.

---

### Q5: How would you structure middleware for a real API?

**Answer:**

Registration order should be:

```javascript
// 1. Security headers first — every response should have them
app.use(helmet());

// 2. CORS — before routes, sets headers on all responses including OPTIONS preflight
app.use(cors(corsOptions));

// 3. Request logging — before business logic
app.use(morgan('dev'));

// 4. Body parsing — before any route that reads req.body
app.use(express.json());

// 5. Request ID — useful for tracing
app.use(attachRequestId);

// 6. Routes (auth applied per-router or per-route)
app.use('/api/v1', apiRouter);

// 7. 404 handler — after all routes
app.use(notFoundHandler);

// 8. Error handler — must be last, must have 4 params
app.use(errorHandler);
```

This order ensures: security on every response, CORS on preflight, body available when routes run, errors cleanly caught.

---

*Next: Module 03 — Routing Architecture*
