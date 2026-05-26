// =============================================================================
// HELMET — Security Headers Deep Dive
// =============================================================================
// helmet() sets ~15 HTTP response headers that defend against common browser
// attacks. Each one is a separate middleware. helmet() stacks them all.
//
// Rule: understand WHY each header exists before trusting the defaults.
// =============================================================================

// ─── WHAT EACH HEADER DOES ───────────────────────────────────────────────────
//
// Content-Security-Policy (CSP)
//   Tells browsers which sources are allowed to load scripts, styles, images, etc.
//   Blocks inline <script> tags and eval() — kills most XSS attacks.
//   Default: helmet sets a strict policy. For APIs (no HTML), this is mostly
//   irrelevant — but still good defence in depth.
//
// Strict-Transport-Security (HSTS)
//   Tells browsers to ALWAYS use HTTPS for this domain for N seconds.
//   After first visit, browser will never send plaintext HTTP — even if user
//   types http:// manually.
//   Default: max-age=15552000 (180 days). Add includeSubDomains + preload in prod.
//
// X-Frame-Options
//   Prevents your page from being embedded in an <iframe>.
//   Blocks clickjacking — attacker overlays transparent iframe over their page.
//   Default: SAMEORIGIN. For pure APIs: DENY.
//
// X-Content-Type-Options
//   nosniff — prevents browser from guessing content type.
//   Without it: browser may execute a text/plain response as JavaScript if it
//   "looks like" JS. Trivial attack, trivial fix.
//
// Referrer-Policy
//   Controls how much of the URL is sent in the Referer header to other sites.
//   Default: no-referrer — nothing is leaked when users click links.
//
// Permissions-Policy (formerly Feature-Policy)
//   Disables browser APIs your app doesn't use: camera, microphone, geolocation.
//   Reduces attack surface if XSS does occur.
//
// Cross-Origin-Resource-Policy (CORP)
//   Prevents other origins from reading your API responses via <img>, <script>.
//   Default: same-origin.
//
// Cross-Origin-Opener-Policy (COOP)
//   Isolates your browsing context — prevents cross-origin windows from accessing
//   your window object.
//
// Cross-Origin-Embedder-Policy (COEP)
//   Required to enable SharedArrayBuffer and high-resolution timers.
//   Prevents cross-origin resources from loading without explicit permission.
//
// X-DNS-Prefetch-Control
//   off — stops browser from pre-resolving domains in your page.
//   Prevents information leakage about third-party resources you link to.
//
// X-Download-Options (IE only)
//   noopen — prevents IE from opening downloads in the context of your site.
//   Mostly historical but helmet includes it.
//
// X-Permitted-Cross-Domain-Policies
//   none — blocks Adobe Flash/Reader from loading cross-domain content.
//   Mostly historical but still in the spec.
//
// X-Powered-By
//   helmet REMOVES this header (Express sets it by default).
//   Hiding "X-Powered-By: Express" doesn't really stop attackers — it's security
//   through obscurity — but no benefit to advertising your stack.
// =============================================================================

export const helmetOptions = {
  // CSP: relax defaults for APIs (no browser-rendered HTML)
  // For apps that serve HTML, configure src directives carefully.
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],     // block Flash/plugins
      frameSrc: ["'none'"],      // block all iframe embedding
      upgradeInsecureRequests: [], // auto-upgrade http:// to https:// in HTML
    },
  },

  // HSTS: 1 year, include subdomains in production
  // Warning: once sent, browsers enforce this for max-age seconds.
  // Wrong config can lock users out of your site if you lose HTTPS.
  hsts: {
    maxAge: 31536000,        // 1 year in seconds
    includeSubDomains: true, // also enforce on sub.yourdomain.com
    preload: false,          // set true only when submitting to browser preload lists
  },

  // For pure REST APIs: DENY is safe. Only HTML apps need SAMEORIGIN.
  frameguard: { action: 'deny' },

  // Referrer policy: no-referrer for APIs is ideal
  referrerPolicy: { policy: 'no-referrer' },
};
