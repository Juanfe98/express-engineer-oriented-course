# Module 01: Express Fundamentals

## What is Express?

Express is a **minimal, unopinionated web framework** for Node.js. "Minimal" is the key word — it gives you routing and middleware and not much else. You pick the rest.

Under the hood, Express wraps Node's built-in `http` module:

```
http.createServer(requestHandler)
                      │
                      └── express() IS the requestHandler
```

The `app` object that `express()` returns is a function with the signature Node expects: `(req, res) => void`. You could write it manually:

```javascript
import http from 'http';
import express from 'express';

const app = express();
app.get('/', (req, res) => res.send('Hello'));

// These two lines are equivalent to app.listen(3000):
const server = http.createServer(app);
server.listen(3000);
```

Express adds on top of raw Node:
- **Routing** — map HTTP method + path to handler functions
- **Middleware pipeline** — composable chain of functions processing each request
- **Enhanced req/res** — `req.params`, `req.query`, `res.json()`, etc.

---

## The Request/Response Lifecycle

```
Browser / API Client
       │
       │  HTTP Request (method + path + headers + body)
       ▼
┌─────────────────────────────────────────────────┐
│                  Express App                    │
│                                                 │
│  1. Parse URL, method, headers                  │
│  2. Walk middleware/route list (in order)       │
│  3. First matching route handles the request    │
│  4. Handler builds and sends response           │
└─────────────────────────────────────────────────┘
       │
       │  HTTP Response (status + headers + body)
       ▼
Browser / API Client
```

The crucial point: **Express walks the list in registration order and stops at the first match**. Order matters.

---

## Creating an App

```javascript
import express from 'express';

const app = express(); // creates the Application object

app.listen(3000, () => {
  console.log('Server running on port 3000');
});
```

`app.listen()` is shorthand for `http.createServer(app).listen()`.

---

## The `req` Object

`req` is an enhanced version of Node's `IncomingMessage`. The properties you'll use daily:

| Property | What it contains | Example |
|----------|-----------------|---------|
| `req.method` | HTTP method | `'GET'`, `'POST'` |
| `req.url` | Full URL with query string | `'/users?page=2'` |
| `req.path` | Path only (no query string) | `'/users'` |
| `req.params` | Named URL segments | `{ id: '123' }` |
| `req.query` | Parsed query string | `{ page: '2', sort: 'asc' }` |
| `req.body` | Parsed request body (needs middleware) | `{ name: 'Alice' }` |
| `req.headers` | All request headers | `{ 'content-type': 'application/json' }` |
| `req.ip` | Client IP address | `'::1'` |

> **Important:** `req.query` values are **always strings**, even if the value looks like a number. `?limit=10` gives you `{ limit: '10' }` — always parse explicitly.

---

## The `res` Object

`res` is an enhanced version of Node's `ServerResponse`. The most important methods:

```javascript
// Send a JSON response (sets Content-Type: application/json)
res.json({ message: 'Hello' });

// Send a plain text or HTML response
res.send('Hello World');

// Set the HTTP status code (chainable)
res.status(404).json({ error: 'Not found' });

// Send with no body (useful for 204 No Content)
res.status(204).end();

// Redirect the client
res.redirect('/new-path');           // 302 by default
res.redirect(301, '/permanent');     // 301 Moved Permanently

// Set a response header
res.set('X-Custom-Header', 'value');
res.set({ 'X-A': '1', 'X-B': '2' }); // multiple at once
```

> **`res.json()` vs `res.send()`:** Always use `res.json()` for API responses. It's explicit — it always sets `Content-Type: application/json` and runs `JSON.stringify()`. `res.send()` with an object does the same thing internally, but using `res.json()` communicates intent.

---

## HTTP Methods and Route Definition

```javascript
// Syntax: app.METHOD(path, handler)

app.get('/users', handler);      // Read: fetch a collection or resource
app.post('/users', handler);     // Create: add a new resource
app.put('/users/:id', handler);  // Update: full replacement of a resource
app.patch('/users/:id', handler);// Update: partial update
app.delete('/users/:id', handler);// Delete: remove a resource
app.all('/path', handler);       // Match any HTTP method
```

### PUT vs PATCH — this comes up in interviews

| | PUT | PATCH |
|-|-----|-------|
| Semantics | Full replacement | Partial update |
| Client sends | All fields | Only changed fields |
| Missing fields | Treated as null/removed | Untouched |
| Idempotent? | Yes | Not required to be |

In practice, most REST APIs use PATCH more because it's safer — a client updating only the `status` field shouldn't need to know all other fields to avoid accidentally nulling them.

---

## Route Parameters (`:param`)

Route params capture named segments of the URL path:

```javascript
app.get('/users/:id', (req, res) => {
  // GET /users/42  →  req.params = { id: '42' }
  const { id } = req.params;
  res.json({ userId: id });
});

// Multiple params
app.get('/users/:userId/posts/:postId', (req, res) => {
  // GET /users/1/posts/99  →  req.params = { userId: '1', postId: '99' }
  const { userId, postId } = req.params;
  res.json({ userId, postId });
});
```

> **Gotcha — Route order matters:** If you have both `/users/me` and `/users/:id`, register `/users/me` FIRST. Otherwise Express captures `'me'` as the `:id` param.

```javascript
// ✅ Correct order
app.get('/users/me', handler);   // specific first
app.get('/users/:id', handler);  // parameterized second

// ❌ Wrong order — /users/me never reaches its handler
app.get('/users/:id', handler);  // 'me' captured as id
app.get('/users/me', handler);   // unreachable
```

---

## Query Strings (`?key=value`)

```javascript
// GET /search?q=express&limit=10&page=2
app.get('/search', (req, res) => {
  // req.query = { q: 'express', limit: '10', page: '2' }
  const {
    q = '',
    limit = '20',   // default values via destructuring
    page = '1',
  } = req.query;

  // ⚠️ Always parse numbers — query values are ALWAYS strings
  res.json({
    query: q,
    limit: Number(limit),
    page: Number(page),
    offset: (Number(page) - 1) * Number(limit),
  });
});
```

**Rule of thumb:** Use route params to *identify* a resource, query strings to *filter/sort/paginate* a collection.

```
GET /users/42          ← route param: "which user?"
GET /users?role=admin  ← query string: "which users from the collection?"
```

---

## Request Body

Express does not parse request bodies by default. You need middleware:

```javascript
// Must register BEFORE any routes that need req.body
app.use(express.json());                      // parses application/json
app.use(express.urlencoded({ extended: true })); // parses HTML form data
```

```javascript
app.post('/users', (req, res) => {
  // Client sends: POST /users
  // Body: { "name": "Alice", "email": "alice@example.com" }
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: 'name and email are required' });
  }

  res.status(201).json({
    id: '1',
    name,
    email,
  });
});
```

> **Without `express.json()`:** `req.body` is `undefined`. This is a very common beginner mistake.

---

## HTTP Status Codes You Must Know

```
2xx — Success
  200 OK              Successful GET, PUT, PATCH, DELETE
  201 Created         POST that created a resource
  204 No Content      Success with no response body (DELETE)

3xx — Redirection
  301 Moved Permanently   Permanent redirect (update bookmarks)
  302 Found               Temporary redirect (default for res.redirect())

4xx — Client Error
  400 Bad Request         Malformed request, invalid data
  401 Unauthorized        Not authenticated (no token / bad token)
  403 Forbidden           Authenticated but not authorized
  404 Not Found           Resource doesn't exist
  409 Conflict            Duplicate (e.g., email already taken)
  422 Unprocessable       Validation errors (valid format, invalid values)
  429 Too Many Requests   Rate limit exceeded

5xx — Server Error
  500 Internal Server Error   Unhandled server error
  503 Service Unavailable     Temporarily down (maintenance, overload)
```

> **401 vs 403:** "401 Unauthorized" means "you didn't tell me who you are." "403 Forbidden" means "I know who you are, but you can't do this." The naming is misleading (401 should be called "Unauthenticated") but it's the standard.

---

## Multiple Handlers Per Route

Express accepts multiple handlers for a single route — they run in sequence and must call `next()` to pass control:

```javascript
const validateId = (req, res, next) => {
  if (isNaN(Number(req.params.id))) {
    return res.status(400).json({ error: 'ID must be a number' });
  }
  next(); // pass control to the next handler
};

const getUser = (req, res) => {
  res.json({ id: req.params.id, name: 'Alice' });
};

// Both handlers run in order
app.get('/users/:id', validateId, getUser);

// Equivalent with array:
app.get('/users/:id', [validateId, getUser]);
```

This is the foundation of middleware composition, which we'll explore deeply in Module 02.

---

## Running Module 01

```bash
node src/module-01/index.js
```

Test routes with curl or a REST client:

```bash
# Basic routes
curl http://localhost:3001/
curl http://localhost:3001/response-types

# Route params
curl http://localhost:3001/users/42
curl http://localhost:3001/users/1/posts/99

# Query strings
curl "http://localhost:3001/search?q=express&limit=5&page=2"

# Request body (POST)
curl -X POST http://localhost:3001/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@example.com"}'

# PUT and PATCH
curl -X PUT http://localhost:3001/users/1 \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice Updated","email":"alice@example.com"}'

curl -X PATCH http://localhost:3001/users/1 \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice Patched"}'

# DELETE
curl -X DELETE http://localhost:3001/users/1

# Inspect req object
curl "http://localhost:3001/inspect?foo=bar"

# Route order demo
curl http://localhost:3001/users/me
curl http://localhost:3001/users/123
```

---

## Express 4 vs Express 5 — Key Differences

We're using **Express 5** (the latest major version). Important changes from v4:

| Feature | Express 4 | Express 5 |
|---------|-----------|-----------|
| Async error handling | Manual `try/catch + next(err)` | Automatic — rejected promises auto-forwarded to error handler |
| Wildcard routes | `app.get('*', ...)` | `app.get('{*}', ...)` or `app.get('/{*path}', ...)` |
| `res.redirect()` | Works same | Minor behavior updates |
| `path-to-regexp` | v0.x | v8.x (stricter syntax) |

The biggest win in Express 5: async route handlers don't need try/catch:

```javascript
// Express 4 — needed try/catch
app.get('/users/:id', async (req, res, next) => {
  try {
    const user = await findUser(req.params.id);
    res.json(user);
  } catch (err) {
    next(err); // manually forward to error handler
  }
});

// Express 5 — async errors auto-forwarded to error handler
app.get('/users/:id', async (req, res) => {
  const user = await findUser(req.params.id); // if this throws, error handler gets it
  res.json(user);
});
```

---

## SR Interview Questions — Module 01

---

### Q1: Explain the Express request/response lifecycle.

**Answer:**

When a request arrives, Node's `http` module creates `IncomingMessage` (req) and `ServerResponse` (res) objects and calls the Express app function with them. Express then walks its internal route/middleware registry in order, testing each entry against the request's method and path. When a match is found, Express calls the handler (or chain of handlers). The handler is responsible for sending a response. If no route matches, Express 5 throws a 404 error (Express 4 just left the request hanging unless you had a catch-all).

Key points to hit in an interview:
- Express is a function Node's http module calls
- Routing is sequential — first match wins
- Someone must always send a response or call next()

---

### Q2: What's the difference between `res.send()` and `res.json()`?

**Answer:**

`res.json()` always:
1. Sets `Content-Type: application/json`
2. Runs the value through `JSON.stringify()`

`res.send()` infers the content type:
- String → `text/html`
- Buffer → `application/octet-stream`
- Object → converts to JSON, but this is `res.json()` behavior internally

For APIs, always use `res.json()`. It's explicit, it's clear to readers, and it can't accidentally send the wrong content type.

---

### Q3: What happens when two routes could both match a request?

**Answer:**

Express evaluates routes in the order they're registered and executes the **first match only**. If you have:

```javascript
app.get('/users/:id', handler1);
app.get('/users/me', handler2);
```

A `GET /users/me` request matches `:id` first (with `id = 'me'`), so `handler2` never runs. The fix: register specific routes before parameterized ones. This is a common interview gotcha and a real source of bugs.

---

### Q4: When do you use route params vs query strings?

**Answer:**

Route params (`/users/:id`) identify a **specific resource**. Query strings (`/users?role=admin&page=2`) **filter, sort, or paginate** a collection.

Rule: if the value changes which resource you're talking about, it's a param. If it changes how you retrieve the resource, it's a query string.

```
GET /users/42          ← "give me user 42"
GET /users?role=admin  ← "give me all users, filtered by role=admin"
GET /posts/42/comments?sort=newest ← post 42 is a param, sort is a query string
```

---

### Q5: What's the difference between PUT and PATCH, and which should you prefer?

**Answer:**

PUT is **full replacement** — the client sends a complete representation of the resource, replacing everything. PATCH is **partial update** — the client sends only the fields to change.

Prefer PATCH for most updates because:
1. Safer — a client updating only `status` doesn't accidentally null out fields it doesn't know about
2. Bandwidth-efficient — don't send the full object for a small change
3. PUT requires the client to know the full current state of the resource

Use PUT when you're building APIs where idempotency of the full state is critical, or for simple resources where "replace everything" is actually the right semantics (e.g., updating a configuration object).

---

*Next: Module 02 — Middleware Deep Dive*
