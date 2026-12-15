export class ReviewError extends Error {
  constructor(message: string, public code: string, public metadata?: Record<string, unknown>) {
    super(message); this.name = 'ReviewError';
  }
}
export const ErrorCodes = {
  MISSING_API_KEY: 'MISSING_API_KEY', MISSING_GITHUB_TOKEN: 'MISSING_GITHUB_TOKEN',
  INVALID_CONFIG: 'INVALID_CONFIG', PR_NOT_FOUND: 'PR_NOT_FOUND', FILE_NOT_FOUND: 'FILE_NOT_FOUND',
  GITHUB_API_ERROR: 'GITHUB_API_ERROR', RATE_LIMITED: 'RATE_LIMITED',
  AGENT_TIMEOUT: 'AGENT_TIMEOUT', AGENT_FAILED: 'AGENT_FAILED',
  STRUCTURED_OUTPUT_FAILED: 'STRUCTURED_OUTPUT_FAILED', RETRY_EXHAUSTED: 'RETRY_EXHAUSTED',
  VALIDATION_FAILED: 'VALIDATION_FAILED', UNKNOWN_ERROR: 'UNKNOWN_ERROR'
} as const;
export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes];
export function isReviewError(error: unknown): error is ReviewError { return error instanceof ReviewError; }
export function isRetryable(error: unknown): boolean {
  if (isReviewError(error)) return error.code === ErrorCodes.RATE_LIMITED;
  const status = (error as { status?: number } | null)?.status;
  const code = (error as { code?: string } | null)?.code;
  return status === 429 || (typeof status === 'number' && status >= 500) ||
    ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN'].includes(code || '');
}
/** maxRetries is the total number of attempts, including the first. */
export async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3, delayMs = 1000): Promise<T> {
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 1 || !Number.isFinite(delayMs) || delayMs < 0)
    throw new ReviewError('Invalid retry settings.', ErrorCodes.INVALID_CONFIG);
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try { return await fn(); }
    catch (error) {
      if (!isRetryable(error)) throw error;
      if (attempt === maxRetries)
        throw new ReviewError('Transient operation exhausted retry attempts.', ErrorCodes.RETRY_EXHAUSTED, { attempts: attempt });
      await new Promise(resolve => setTimeout(resolve, Math.min(30000, delayMs * 2 ** (attempt - 1) + Math.random() * 100)));
    }
  }
  throw new Error('Unreachable');
}
export async function withTimeout<T>(fn: () => Promise<T>, timeoutMs: number, message = 'Operation timed out'): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Invalid timeout.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([Promise.resolve().then(fn), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ReviewError(message, ErrorCodes.AGENT_TIMEOUT, { timeoutMs })), timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}
export function formatError(error: unknown): string {
  return isReviewError(error) ? '[' + error.code + '] ' + error.message : error instanceof Error ? error.message : String(error);
}


