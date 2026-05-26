// =============================================================================
// MODULE 01: Express Fundamentals
// =============================================================================
// What this file teaches:
//   - What the `app` object actually is
//   - req/res objects and their key properties
//   - HTTP methods: GET, POST, PUT, PATCH, DELETE
//   - Route parameters vs query strings
//   - Body parsing (why you need middleware)
//   - Correct HTTP status codes
//   - Route matching order gotcha
//
// Run: node src/module-01/index.js
// Then test with curl or any REST client (Bruno, Insomnia, Postman).
// =============================================================================

import express from "express";

// express() returns a function — not a class, not an object in the OOP sense.
// Node's http.createServer() accepts a function (req, res) => void.
// Express IS that function, enhanced with routing and middleware.
const app = express();

// =============================================================================
// BODY PARSERS — must register BEFORE routes that read req.body
// =============================================================================

// Without this: req.body === undefined for JSON requests
app.use(express.json());

// Without this: req.body === undefined for HTML form submissions
app.use(express.urlencoded({ extended: true }));

// =============================================================================
// BASIC ROUTES
// =============================================================================

app.get("/", (req, res) => {
  // res.json() sets Content-Type: application/json automatically
  // res.send() with a string would set Content-Type: text/html
  // For APIs, always use res.json()
  res.json({
    module: "01 - Express Fundamentals",
    tip: "Express is a thin wrapper around Node's http module",
  });
});

// =============================================================================
// RESPONSE METHODS
// =============================================================================

app.get("/response-types", (req, res) => {
  // Most important res methods:
  //   res.json(obj)              → JSON body, Content-Type: application/json
  //   res.send(string|obj|buf)   → infers Content-Type from value type
  //   res.status(code)           → sets status code (chainable)
  //   res.set(header, value)     → sets response header
  //   res.redirect([code], url)  → 302 by default
  //   res.end()                  → end with no body

  res.json({
    message: "All response examples in this module",
    status200: "GET / → res.json()",
    status201: "POST /users → res.status(201).json()",
    status400: "POST /users with bad data → res.status(400).json()",
    status204: "DELETE /users/:id → res.status(204).end()",
  });
});

// =============================================================================
// ROUTE PARAMETERS
// =============================================================================

// :id is a named capture segment. Express parses it into req.params.id
app.get("/users/:id", (req, res) => {
  // GET /users/42  →  req.params = { id: '42' }
  // req.params values are ALWAYS strings even if they look like numbers
  const { id } = req.params;

  // In a real app: validate, then fetch from DB
  res.json({
    userId: id,
    idType: typeof id, // always 'string'
    parsedId: Number(id),
    tip: "req.params values are always strings — parse numbers explicitly",
  });
});

// Multiple params in one route
app.get("/users/:userId/posts/:postId", (req, res) => {
  // GET /users/1/posts/99  →  req.params = { userId: '1', postId: '99' }
  const { userId, postId } = req.params;
  res.json({ userId, postId });
});

// =============================================================================
// ROUTE ORDER MATTERS — specific before parameterized
// =============================================================================

// ✅ /users/me defined BEFORE /users/:id
// If this were below /users/:id, Express would capture 'me' as the id param
// and this handler would NEVER run.
app.get("/users/me", (req, res) => {
  res.json({
    message: "Current authenticated user",
    tip: "Specific routes must come BEFORE parameterized routes",
    warning: "If /users/:id was above this, 'me' would be captured as the id",
  });
});

// =============================================================================
// QUERY STRINGS
// =============================================================================

// GET /search?q=express&limit=10&page=2
app.get("/search", (req, res) => {
  // req.query = { q: 'express', limit: '10', page: '2' }
  // All values are STRINGS — this is a very common bug source
  const {
    q = "",
    limit = "20",
    page = "1",
    sort = "asc",
  } = req.query;

  const limitNum = Number(limit);
  const pageNum = Number(page);

  res.json({
    query: q,
    limit: limitNum,
    page: pageNum,
    sort,
    offset: (pageNum - 1) * limitNum,
    tip: "Route params = identify a resource. Query strings = filter/sort/paginate.",
  });
});

// =============================================================================
// REQUEST BODY — POST, PUT, PATCH
// =============================================================================

// POST — create a new resource
// Convention: return 201 Created with the created resource
app.post("/users", (req, res) => {
  // req.body requires express.json() middleware (registered at top)
  const { name, email } = req.body;

  // Always validate user input at the boundary
  if (!name || !email) {
    // 400 Bad Request — client sent incomplete data
    return res.status(400).json({
      error: "name and email are required",
    });
  }

  // Simulate creating a user
  const newUser = {
    id: Date.now().toString(), // real app would use a DB-generated ID
    name,
    email,
    createdAt: new Date().toISOString(),
  };

  // 201 Created — the correct status code for successful resource creation
  res.status(201).json(newUser);
});

// PUT — full replacement of a resource
// Client MUST send ALL fields — missing fields mean null/removed
app.put("/users/:id", (req, res) => {
  const { id } = req.params;
  const body = req.body; // expects full user object

  res.json({
    id,
    ...body,
    updatedAt: new Date().toISOString(),
    tip: "PUT = full replacement. Client sends all fields.",
  });
});

// PATCH — partial update
// Client sends ONLY the fields they want to change
app.patch("/users/:id", (req, res) => {
  const { id } = req.params;
  const updates = req.body; // only the changed fields

  // In a real app: fetch existing, merge updates, save
  res.json({
    id,
    ...updates,
    updatedAt: new Date().toISOString(),
    tip: "PATCH = partial update. Only send what changed.",
  });
});

// DELETE — remove a resource
app.delete("/users/:id", (req, res) => {
  const { id } = req.params;

  // Options for DELETE response:
  //   204 No Content — success, no body (most RESTful)
  //   200 OK — success with confirmation message
  res.status(200).json({ message: `User ${id} deleted` });
});

// =============================================================================
// INSPECTING THE REQ OBJECT
// =============================================================================

app.get("/inspect", (req, res) => {
  // Most useful req properties — useful reference when debugging
  res.json({
    // HTTP metadata
    method: req.method,       // 'GET'
    url: req.url,             // '/inspect?foo=bar'
    path: req.path,           // '/inspect' (no query string)
    protocol: req.protocol,   // 'http' or 'https'
    hostname: req.hostname,   // 'localhost'
    ip: req.ip,               // client IP

    // Parsed data
    params: req.params,       // route params (empty for /inspect)
    query: req.query,         // { foo: 'bar' } for ?foo=bar
    // body: req.body          // only on POST/PUT/PATCH

    // Headers
    headers: req.headers,     // all request headers
    contentType: req.get("Content-Type"), // req.get() reads specific headers
  });
});

// =============================================================================
// STATUS CODE REFERENCE ENDPOINT
// =============================================================================

// Try: GET /status?code=404  or  GET /status?code=201
app.get("/status", (req, res) => {
  const code = Number(req.query.code) || 200;
  const messages = {
    200: "OK — general success",
    201: "Created — resource was created",
    204: "No Content — success with no body",
    400: "Bad Request — invalid input from client",
    401: "Unauthorized — not authenticated",
    403: "Forbidden — authenticated but not allowed",
    404: "Not Found — resource doesn't exist",
    409: "Conflict — duplicate resource (e.g., email taken)",
    422: "Unprocessable Entity — validation errors",
    500: "Internal Server Error — server-side bug",
  };

  res.status(code).json({
    status: code,
    meaning: messages[code] || "Unknown status code",
  });
});

// =============================================================================
// START SERVER
// =============================================================================

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`\nModule 01 — Fundamentals → http://localhost:${PORT}`);
  console.log("\nTest routes:");
  console.log(`  GET    http://localhost:${PORT}/`);
  console.log(`  GET    http://localhost:${PORT}/response-types`);
  console.log(`  GET    http://localhost:${PORT}/users/me           ← specific`);
  console.log(`  GET    http://localhost:${PORT}/users/42           ← parameterized`);
  console.log(`  GET    http://localhost:${PORT}/users/1/posts/99`);
  console.log(`  GET    http://localhost:${PORT}/search?q=express&limit=5&page=2`);
  console.log(`  POST   http://localhost:${PORT}/users              ← body: {name,email}`);
  console.log(`  PUT    http://localhost:${PORT}/users/1            ← body: full user`);
  console.log(`  PATCH  http://localhost:${PORT}/users/1            ← body: partial`);
  console.log(`  DELETE http://localhost:${PORT}/users/1`);
  console.log(`  GET    http://localhost:${PORT}/inspect?foo=bar`);
  console.log(`  GET    http://localhost:${PORT}/status?code=404`);
});
