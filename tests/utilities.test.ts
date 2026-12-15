import { afterEach, describe, expect, it, vi } from 'vitest';
import { withRetry, withTimeout } from '../src/utils/error-handler.js';
import { RateLimiter, withRateLimit } from '../src/utils/rate-limiter.js';
import { ReportGenerator } from '../src/utils/report-generator.js';
import { buildSdkEnv } from '../src/utils/sdk-env.js';
import { fixture } from './fixture.js';
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
describe('Reliability', () => {
  it('retries transient errors and succeeds', async () => {
    vi.useFakeTimers();
    const fn = vi.fn().mockRejectedValueOnce({ status: 429 }).mockResolvedValue('ok');
    const result = withRetry(fn, 3, 10);
    await vi.runAllTimersAsync();
    expect(await result).toBe('ok'); expect(fn).toHaveBeenCalledTimes(2);
  });
  it('does not retry authentication failures', async () => {
    const fn = vi.fn().mockRejectedValue({ status: 401 });
    await expect(withRetry(fn)).rejects.toEqual({ status: 401 });
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('reports exhausted transient retries', async () => {
    vi.useFakeTimers();
    const fn = vi.fn().mockRejectedValue({ status: 503 });
    const check = expect(withRetry(fn, 2, 1)).rejects.toMatchObject({ code: 'RETRY_EXHAUSTED' });
    await vi.runAllTimersAsync(); await check; expect(fn).toHaveBeenCalledTimes(2);
  });
  it('times out and clears the timer after success', async () => {
    vi.useFakeTimers();
    expect(await withTimeout(async () => 42, 100)).toBe(42);
    expect(vi.getTimerCount()).toBe(0);
    const check = expect(withTimeout(() => new Promise(() => {}), 50)).rejects.toMatchObject({ code: 'AGENT_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(50); await check;
  });
  it('prevents concurrent over-admission and wakes queued requests', async () => {
    const limiter = new RateLimiter({ maxConcurrent: 1 });
    await limiter.acquire();
    let admitted = false;
    const queued = limiter.acquire().then(() => { admitted = true; });
    await Promise.resolve(); expect(admitted).toBe(false);
    limiter.release(); await queued;
    expect(limiter.getStatus().activeRequests).toBe(1); limiter.release();
  });
  it('waits for the sliding window to expire', async () => {
    vi.useFakeTimers();
    const limiter = new RateLimiter({ maxRequestsPerMinute: 1 });
    await limiter.acquire(); limiter.release();
    const queued = limiter.acquire();
    await vi.advanceTimersByTimeAsync(60000); await queued;
    expect(limiter.getStatus().requestsInWindow).toBe(1); limiter.release();
  });
  it('releases failed work but never releases an unacquired slot', async () => {
    const limiter = new RateLimiter({ maxConcurrent: 1 });
    await expect(withRateLimit(limiter, async () => { throw new Error('failed'); })).rejects.toThrow('failed');
    expect(limiter.getStatus().activeRequests).toBe(0);
    await limiter.acquire();
    await expect(withRateLimit(limiter, async () => 1, 200000)).rejects.toThrow('Token');
    expect(limiter.getStatus().activeRequests).toBe(1); limiter.release();
  });
  it('rejects impossible rate configurations', () => {
    expect(() => new RateLimiter({ maxConcurrent: 0 })).toThrow();
  });
  it('preserves an explicitly empty API base URL', () => {
    vi.stubEnv('ANTHROPIC_BASE_URL', '');
    expect(buildSdkEnv().ANTHROPIC_BASE_URL).toBe('');
  });
});
describe('Reports', () => {
  it('escapes hostile HTML and preserves full actionable details', () => {
    const data = fixture();
    data.recommendations[0]!.description = '<script>alert(1)</script>';
    const generator = new ReportGenerator();
    const html = generator.generateHTMLReport(data);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Bind parameters.');
    expect(html).toContain('Tests not run.');
    expect(JSON.parse(generator.generateJSONReport(data))).toEqual(data);
  });
});

