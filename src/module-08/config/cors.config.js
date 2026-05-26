// =============================================================================
// CORS CONFIGURATION — Production-grade allowlist pattern
// =============================================================================
// cors() with no options = allow ALL origins. Never do this in production.
//
// HOW CORS WORKS:
//   1. Browser sends preflight OPTIONS request with Origin header
//   2. Server responds with Access-Control-Allow-Origin header
//   3. If origin matches, browser allows the actual request
//   4. cors() middleware handles all of this — but you must configure the origin
//
// THE ATTACK:
//   If your API allows all origins, an attacker's site (evil.com) can make
//   authenticated requests to your API using your users' cookies/tokens.
//   CORS is the browser's enforcement mechanism — servers must opt into cross-origin.
//
// Note: CORS is browser-enforced only. curl and Postman ignore CORS headers.
// CORS protects users, not your API endpoints directly.
// =============================================================================

const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',  // Vite dev server
  'http://localhost:3000',  // React dev server
  // In production, add your real domain:
  // 'https://app.yourdomain.com',
]);

export const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman, server-to-server)
    if (!origin) return callback(null, true);

    if (ALLOWED_ORIGINS.has(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS: origin '${origin}' not allowed`));
    }
  },

  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

  allowedHeaders: ['Content-Type', 'Authorization'],

  // Allow browser to read Authorization response header
  exposedHeaders: ['X-Request-Id'],

  // Allow cookies/Authorization header in cross-origin requests
  credentials: true,

  // Cache preflight response for 2 hours — reduces OPTIONS request overhead
  maxAge: 7200,
};
