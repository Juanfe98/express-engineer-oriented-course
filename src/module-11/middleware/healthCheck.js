// =============================================================================
// HEALTH CHECK ENDPOINTS
// =============================================================================
// Production systems need TWO distinct health checks:
//
// LIVENESS  → /health/live
//   "Is the process alive and not deadlocked?"
//   Checked by: Kubernetes kubelet (liveness probe)
//   On failure: k8s restarts the container
//   Should: always respond quickly (< 100ms), never call external services
//   Returns: 200 always (if the process can respond, it's alive)
//
// READINESS → /health/ready
//   "Is the service ready to receive traffic?"
//   Checked by: Kubernetes kubelet (readiness probe) + load balancer
//   On failure: k8s removes pod from service endpoints (no new traffic)
//   Should: check all critical dependencies (DB, cache, external APIs)
//   Returns: 200 if all deps healthy, 503 if any dep is down
//
// WHY SEPARATE?
//   A pod starting up is alive (process runs) but not ready (DB not connected).
//   A pod under heavy load may not be ready (DB pool exhausted) but is alive.
//   Merging them means k8s restarts healthy pods unnecessarily, or sends
//   traffic to pods that can't handle it.
//
// STARTUP PROBE (k8s only):
//   A third probe type — gives slow-starting apps time to boot.
//   Uses /health/live with a higher failureThreshold and initialDelaySeconds.
// =============================================================================

export const makeLivenessHandler = () => (req, res) => {
  // Minimal check — if we got here the event loop is running and we can respond
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  });
};

export const makeReadinessHandler = ({ checks = [] } = {}) => async (req, res) => {
  // Run all dependency checks in parallel
  const results = await Promise.allSettled(checks.map(async (check) => {
    const start = Date.now();
    await check.fn();
    return { name: check.name, status: 'ok', latencyMs: Date.now() - start };
  }));

  const dependencies = results.map((result, i) => {
    if (result.status === 'fulfilled') return result.value;
    return {
      name: checks[i].name,
      status: 'error',
      error: result.reason?.message ?? 'unknown error',
    };
  });

  const allHealthy = dependencies.every((d) => d.status === 'ok');

  // 503 Service Unavailable — pod removed from load balancer rotation
  res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    dependencies,
  });
};

// ─── Example dependency check functions ───────────────────────────────────────
// Pass these as `checks` to makeReadinessHandler.
//
// export const checkDatabase = {
//   name: 'database',
//   fn: async () => {
//     // Lightweight query — not a full table scan
//     db.prepare('SELECT 1').get();
//   },
// };
//
// export const checkRedis = {
//   name: 'redis',
//   fn: async () => {
//     await redisClient.ping();
//   },
// };
