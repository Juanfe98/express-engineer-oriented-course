import { describe, it, expect, vi } from 'vitest';
import { CircuitBreaker, CircuitOpenError } from './circuit-breaker.js';

const delay = (ms) => new Promise(res => setTimeout(res, ms));
const fail  = () => Promise.reject(new Error('downstream error'));
const pass  = (val = 'ok') => () => Promise.resolve(val);

describe('CircuitBreaker', () => {
  it('passes requests through when CLOSED', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3 });
    const result = await cb.execute(pass('hello'));
    expect(result).toBe('hello');
    expect(cb.getState()).toBe('CLOSED');
  });

  it('trips to OPEN after failureThreshold consecutive failures', async () => {
    const onStateChange = vi.fn();
    const cb = new CircuitBreaker({ failureThreshold: 3, onStateChange });

    for (let i = 0; i < 3; i++) {
      await cb.execute(fail).catch(() => {});
    }

    expect(cb.getState()).toBe('OPEN');
    expect(onStateChange).toHaveBeenCalledWith('OPEN', 'CLOSED');
  });

  it('throws CircuitOpenError immediately when OPEN', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 1 });
    await cb.execute(fail).catch(() => {});

    const fnSpy = vi.fn(pass());
    await expect(cb.execute(fnSpy)).rejects.toBeInstanceOf(CircuitOpenError);
    expect(fnSpy).not.toHaveBeenCalled(); // fn must NOT be called
  });

  it('resets failure counter on success in CLOSED state', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3 });
    await cb.execute(fail).catch(() => {});
    await cb.execute(fail).catch(() => {});
    await cb.execute(pass());         // success resets counter
    await cb.execute(fail).catch(() => {}); // only 1 failure now
    expect(cb.getState()).toBe('CLOSED');
    expect(cb.getFailures()).toBe(1);
  });

  it('transitions OPEN → HALF_OPEN after recoveryTimeout', async () => {
    const onStateChange = vi.fn();
    const cb = new CircuitBreaker({
      failureThreshold: 1,
      recoveryTimeout: 50,
      onStateChange,
    });

    await cb.execute(fail).catch(() => {});
    expect(cb.getState()).toBe('OPEN');

    await delay(60);
    await cb.execute(pass()).catch(() => {});
    expect(onStateChange).toHaveBeenCalledWith('HALF_OPEN', 'OPEN');
  });

  it('transitions HALF_OPEN → CLOSED on success', async () => {
    const onStateChange = vi.fn();
    const cb = new CircuitBreaker({ failureThreshold: 1, recoveryTimeout: 50, onStateChange });
    await cb.execute(fail).catch(() => {});
    await delay(60);
    await cb.execute(pass('recovered'));
    expect(cb.getState()).toBe('CLOSED');
    expect(onStateChange).toHaveBeenCalledWith('CLOSED', 'HALF_OPEN');
  });

  it('transitions HALF_OPEN → OPEN on failure', async () => {
    const onStateChange = vi.fn();
    const cb = new CircuitBreaker({ failureThreshold: 1, recoveryTimeout: 50, onStateChange });
    await cb.execute(fail).catch(() => {});
    await delay(60);
    await cb.execute(fail).catch(() => {});
    expect(cb.getState()).toBe('OPEN');
    expect(onStateChange).toHaveBeenCalledWith('OPEN', 'HALF_OPEN');
  });

  it('rejects second concurrent request in HALF_OPEN', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 1, recoveryTimeout: 50 });
    await cb.execute(fail).catch(() => {});
    await delay(60);

    const longOp = () => delay(100).then(() => 'done');
    const [r1, r2] = await Promise.allSettled([
      cb.execute(longOp),
      cb.execute(pass()),  // should be rejected — slot taken
    ]);
    expect(r1.status).toBe('fulfilled');
    expect(r2.status).toBe('rejected');
    expect(r2.reason).toBeInstanceOf(CircuitOpenError);
  });

  it('respects isFailure predicate — 4xx errors do not count', async () => {
    const clientError = Object.assign(new Error('bad request'), { status: 400 });
    const cb = new CircuitBreaker({
      failureThreshold: 2,
      isFailure: (err) => err.status >= 500,
    });

    for (let i = 0; i < 5; i++) {
      await cb.execute(() => Promise.reject(clientError)).catch(() => {});
    }
    expect(cb.getState()).toBe('CLOSED'); // 4xx don't trip the breaker
  });
});
