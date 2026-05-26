// Challenge 10: Circuit Breaker
// Docs: docs/module-14-interview-challenges.md#challenge-10-circuit-breaker

export class CircuitBreakerError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CircuitBreakerError';
  }
}

export class CircuitOpenError extends CircuitBreakerError {
  constructor() {
    super('Circuit breaker is OPEN — request rejected');
    this.name = 'CircuitOpenError';
  }
}

export class CircuitBreaker {
  #state = 'CLOSED';
  #failures = 0;
  #lastFailureTime = null;
  #halfOpenInFlight = false;
  #failureThreshold;
  #recoveryTimeout;
  #onStateChange;
  #isFailure;

  /**
   * @param {object} options
   * @param {number}   options.failureThreshold  - Consecutive failures before opening (default: 5)
   * @param {number}   options.recoveryTimeout   - Ms before attempting HALF_OPEN (default: 30_000)
   * @param {function} options.onStateChange     - Called with (newState, oldState) on transitions
   * @param {function} options.isFailure         - (error) => boolean. Defaults to always true.
   */
  constructor({
    failureThreshold = 5,
    recoveryTimeout = 30_000,
    onStateChange = () => {},
    isFailure = () => true,
  } = {}) {
    // TODO: store config
    throw new Error('Not implemented');
  }

  /**
   * Execute fn through the circuit breaker.
   * @template T
   * @param {() => Promise<T>} fn
   * @returns {Promise<T>}
   * @throws {CircuitOpenError} if state is OPEN (and recoveryTimeout hasn't elapsed)
   */
  async execute(fn) {
    // TODO: implement state machine
    // CLOSED:    call fn, track failures, trip if >= failureThreshold
    // OPEN:      check if recoveryTimeout elapsed → HALF_OPEN; else throw CircuitOpenError
    // HALF_OPEN: allow only one in-flight request; success → CLOSED; failure → OPEN
    throw new Error('Not implemented');
  }

  #transition(newState) {
    // TODO: update #state, call #onStateChange(newState, oldState)
  }

  getState() { return this.#state; }
  getFailures() { return this.#failures; }
}
