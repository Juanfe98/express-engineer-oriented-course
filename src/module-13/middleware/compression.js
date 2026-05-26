// =============================================================================
// RESPONSE COMPRESSION
// =============================================================================
// HTTP compression reduces response body size before sending over the wire.
// Client sends: Accept-Encoding: gzip, deflate, br
// Server compresses body and adds: Content-Encoding: gzip
//
// ALGORITHMS (in order of preference):
//   br (Brotli)   — best ratio, ~20-26% smaller than gzip, slower to compress
//   gzip          — widely supported, good ratio, fast
//   deflate       — older, avoid (zlib wrapper inconsistency across clients)
//
// WHEN TO COMPRESS:
//   - Text responses (JSON, HTML, CSS, JS) — high repetition = high compression ratio
//   - Large responses (> 1KB) — compression overhead not worth it for small payloads
//
// WHEN NOT TO COMPRESS:
//   - Already-compressed formats (JPEG, PNG, MP4, ZIP) — compression adds CPU, no gain
//   - Very small responses (< 1KB) — CPU overhead exceeds savings
//   - Streaming responses where you need to see partial data immediately
//
// NOTE: In production behind a reverse proxy (nginx, CloudFront, ALB):
//   Let the proxy handle compression. It's faster, offloads CPU from Node.js,
//   and the proxy can use hardware acceleration for Brotli.
//   Disable Node.js compression if using a proxy: `NODE_COMPRESSION=false`
// =============================================================================

import compression from 'compression';

export const compressionMiddleware = compression({
  // Only compress responses larger than 1KB
  // Compressing tiny JSON responses wastes CPU and adds latency
  threshold: 1024,

  // Compression level 6 — good balance between speed and ratio
  // 1 = fastest (less compression), 9 = slowest (most compression)
  // Default is 6. Level 9 rarely worth the CPU cost.
  level: 6,

  // Custom filter — skip compression for responses that are already compressed
  filter: (req, res) => {
    // If the client set Cache-Control: no-transform, respect it
    if (req.headers['cache-control']?.includes('no-transform')) return false;

    // Use compression's default filter for everything else
    // (checks Content-Type, skips binary formats)
    return compression.filter(req, res);
  },
});
