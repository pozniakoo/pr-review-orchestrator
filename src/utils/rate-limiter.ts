export interface RateLimiterConfig {
  maxRequestsPerMinute: number;
  maxTokensPerMinute: number;
  maxConcurrent: number;
}
export const DEFAULT_RATE_LIMITS: RateLimiterConfig = {
  maxRequestsPerMinute: 50, maxTokensPerMinute: 100000, maxConcurrent: 5
};
/** Limits top-level review admissions, not SDK-internal model/tool calls. */
export class RateLimiter {
  private config: RateLimiterConfig;
  private history: Array<{ timestamp: number; tokens: number }> = [];
  private active = 0;
  private waiters: Array<() => void> = [];
  constructor(config: Partial<RateLimiterConfig> = {}) {
    this.config = { ...DEFAULT_RATE_LIMITS, ...config };
    if (Object.values(this.config).some(n => !Number.isSafeInteger(n) || n <= 0))
      throw new Error('Rate limits must be positive integers.');
  }
  private pruneOldRecords(): void {
    this.history = this.history.filter(r => r.timestamp > Date.now() - 60000);
  }
  canProceed(tokens = 1000): boolean {
    this.pruneOldRecords();
    if (!Number.isFinite(tokens) || tokens < 0) return false;
    return this.active < this.config.maxConcurrent &&
      this.history.length < this.config.maxRequestsPerMinute &&
      this.history.reduce((n, r) => n + r.tokens, 0) + tokens <= this.config.maxTokensPerMinute;
  }
  async acquire(tokens = 1000): Promise<void> {
    if (!Number.isFinite(tokens) || tokens < 0 || tokens > this.config.maxTokensPerMinute)
      throw new Error('Token reservation must fit within the minute limit.');
    while (true) {
      if (this.canProceed(tokens)) {
        // Check and reserve synchronously: multiple waiters cannot over-admit.
        this.active++;
        this.history.push({ timestamp: Date.now(), tokens });
        return;
      }
      if (this.active >= this.config.maxConcurrent) {
        await this.waitForSlot();
      } else {
        await this.waitForRateLimit(tokens);
      }
    }
  }
  private waitForSlot(): Promise<void> {
    return new Promise<void>(resolve => this.waiters.push(resolve));
  }
  private async waitForRateLimit(tokens: number): Promise<void> {
    while (!this.canProceed(tokens)) {
      if (this.active >= this.config.maxConcurrent) { await this.waitForSlot(); continue; }
      const oldest = this.history[0];
      const delay = Math.min(5000, Math.max(1, (oldest?.timestamp ?? Date.now()) + 60000 - Date.now()));
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  release(): void {
    this.active = Math.max(0, this.active - 1);
    // Wake every waiter so remaining capacity can be filled; each rechecks atomically.
    const queued = this.waiters.splice(0);
    queued.forEach(wake => wake());
  }
  getStatus() {
    this.pruneOldRecords();
    const tokens = this.history.reduce((n, r) => n + r.tokens, 0);
    return {
      activeRequests: this.active, requestsInWindow: this.history.length, tokensInWindow: tokens,
      availableRequests: Math.max(0, this.config.maxRequestsPerMinute - this.history.length),
      availableTokens: Math.max(0, this.config.maxTokensPerMinute - tokens)
    };
  }
}
export async function withRateLimit<T>(limiter: RateLimiter, fn: () => Promise<T>, tokens = 1000): Promise<T> {
  await limiter.acquire(tokens);
  try { return await fn(); } finally { limiter.release(); }
}
export const globalRateLimiter = new RateLimiter();


