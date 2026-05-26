// =============================================================================
// MODULE 02: Middleware Deep Dive
// =============================================================================
// What this file teaches:
//   - Middleware pipeline and ordering
//   - Custom middleware patterns (logger, auth, request ID)
//   - Attaching data to req for downstream handlers
//   - Error-handling middleware (4-param signature)
//   - app.use() vs app.get() (method + path matching)
//   - Third-party: morgan, helmet, cors
//   - The notFound + errorHandler pattern
//
// Run: node src/module-02/index.js
// =============================================================================

import express from "express";
import morgan from "morgan";
import helmet from "helmet";
import cors from "cors";

import requestLogger from "./middleware/requestLogger.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";

const app = express();

// =============================================================================
// MIDDLEWARE REGISTRATION ORDER MATTERS — read top-to-bottom
// =============================================================================

// 1. helmet — security headers on EVERY response, must be first
//    Sets: Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, etc.
app.use(helmet());

// 2. cors — CORS headers needed on preflight (OPTIONS) requests before routes run
app.use(
  cors({
    origin: "*", // dev only — in prod: specify allowed origins
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  }),
);

// 3. morgan — HTTP request logging (third-party, more configurable than our custom logger)
//    'dev' format: GET /route 200 3.456 ms - 42
app.use(morgan("dev"));

// 4. Our custom request logger (for educational comparison with morgan)
//    In a real app you'd pick one or the other
app.use(requestLogger);

// 5. Request ID — attach a unique ID to every request for log correlation
app.use((req, res, next) => {
  req.id = crypto.randomUUID();
  res.set("X-Request-Id", req.id); // expose it to the client too
  next();
});

// 6. Body parsers — before any route that reads req.body
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =============================================================================
// AUTH MIDDLEWARE — defined inline for teaching purposes
// In a real app: src/middleware/auth.js (see Module 06)
// =============================================================================

const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  // Validate the Authorization header format
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Missing or malformed Authorization header",
      hint: "Expected: Authorization: Bearer <token>",
    });
  }

  const token = authHeader.slice(7); // strip 'Bearer '

  // Module 06 will do real JWT verification here
  if (token !== "valid-token") {
    return res.status(401).json({ error: "Invalid token" });
  }

  // Attach user to req — downstream handlers use req.user
  req.user = { id: "1", name: "Alice", role: "admin" };
  next();
};

const requireAdmin = (req, res, next) => {
  const userRole = req.user?.role;
  if (userRole === "admin") {
    return next();
  }
  res.status(403).json({ error: "Forbidden" });
};

// =============================================================================
// ROUTES
// =============================================================================

// Public — no auth required
app.get("/", (req, res) => {
  res.json({
    module: "02 - Middleware Deep Dive",
    requestId: req.id, // set by our custom middleware above
    tip: "Check the terminal — you'll see our custom logger output",
  });
});

// Protected — requireAuth middleware runs before the handler
app.get("/protected", requireAuth, (req, res) => {
  // req.user is available because requireAuth attached it
  res.json({
    message: "You reached a protected route",
    user: req.user,
    requestId: req.id,
    tip: "Try this without the Authorization header — you'll get 401",
  });
});

// Middleware as an array — same as passing multiple args
const adminOnlyMiddleware = [requireAuth, requireAdmin];

app.get("/admin", adminOnlyMiddleware, (req, res) => {
  res.json({ message: "Welcome, admin", user: req.user });
});

// =============================================================================
// DEMONSTRATING next(err) — how to trigger the error handler
// =============================================================================

// Route that intentionally throws — demonstrates Express 5 auto-catch
app.get("/error", async (req, res) => {
  // In Express 5: thrown errors in async handlers auto-forward to errorHandler
  // In Express 4: you'd need try/catch + next(err)
  throw Object.assign(new Error("Intentional error for demo"), { status: 500 });
});

// Route that creates a custom 404 error
app.get("/not-there", (req, res, next) => {
  const err = new Error("This specific resource was not found");
  err.status = 404;
  next(err); // skip remaining middleware, jump to errorHandler
});

// =============================================================================
// MIDDLEWARE ORDERING DEMO
// =============================================================================

// This shows how to conditionally apply middleware per-route vs globally.
// The logging middleware already ran for ALL routes above.
// Below we add extra middleware only for this route.

const logExtra = (req, res, next) => {
  console.log(
    `[Extra] Request ID: ${req.id}, User-Agent: ${req.headers["user-agent"]}`,
  );
  next();
};

app.get("/order-demo", logExtra, (req, res) => {
  res.json({
    message: "This route has an extra middleware: logExtra",
    tip: "Middleware can be global (app.use) or per-route (inline arg)",
    requestId: req.id,
  });
});

// =============================================================================
// app.use() PATH PREFIX — scoped middleware
// =============================================================================

// app.use('/prefix', fn) applies fn to any request whose path STARTS WITH /prefix
// This matches: GET /api/anything, POST /api/something, DELETE /api/...
app.use("/api", (req, res, next) => {
  console.log("[API scope] This runs for any /api/* request");
  next();
});

app.get("/api/hello", (req, res) => {
  res.json({ message: "API route reached", requestId: req.id });
});

// =============================================================================
// 404 + ERROR HANDLERS — must come AFTER all routes
// =============================================================================

// notFound: runs only if no route above matched
app.use(notFound);

// errorHandler: 4-param function, Express identifies it as error middleware
app.use(errorHandler);

// =============================================================================
// START SERVER
// =============================================================================

const PORT = process.env.PORT || 3002;

app.listen(PORT, () => {
  console.log(`\nModule 02 — Middleware → http://localhost:${PORT}`);
  console.log("\nTest routes:");
  console.log(`  GET  http://localhost:${PORT}/`);
  console.log(
    `  GET  http://localhost:${PORT}/protected                  ← no auth → 401`,
  );
  console.log(
    `  GET  http://localhost:${PORT}/protected  -H "Authorization: Bearer valid-token"`,
  );
  console.log(
    `  GET  http://localhost:${PORT}/admin      -H "Authorization: Bearer valid-token"`,
  );
  console.log(
    `  GET  http://localhost:${PORT}/error                      ← triggers error handler`,
  );
  console.log(
    `  GET  http://localhost:${PORT}/not-there                  ← custom 404`,
  );
  console.log(`  GET  http://localhost:${PORT}/order-demo`);
  console.log(`  GET  http://localhost:${PORT}/api/hello`);
  console.log(
    `  GET  http://localhost:${PORT}/does-not-exist             ← 404 via notFound mw`,
  );
});
