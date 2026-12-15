import { query, type Options, type SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { validateEnvironment } from './config/env.js';
import { agents } from './agents/index.js';
import { createMcpServersConfig, githubReadTools } from './config/mcp.config.js';
import { ORCHESTRATOR_PROMPT } from './prompts/index.js';
import { ReviewReportSchema, ReviewReportJSONSchema, type ReviewReport } from './types/index.js';
import { ReviewError, ErrorCodes, withRetry } from './utils/error-handler.js';
import { RateLimiter, withRateLimit, type RateLimiterConfig } from './utils/rate-limiter.js';
import { buildSdkEnv } from './utils/sdk-env.js';
import { logger } from './utils/logger.js';

export interface OrchestratorOptions {
  rateLimits?: Partial<RateLimiterConfig>;
  maxTurns?: number;
  timeoutMs?: number;
  maxAttempts?: number;
  maxBudgetUsd?: number;
}
export function validatePullRequest(owner: string, repo: string, prNumber: number): void {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(owner) ||
      !/^[a-zA-Z0-9_.-]+$/.test(repo) || repo === '.' || repo === '..' ||
      !Number.isSafeInteger(prNumber) || prNumber < 1) {
    throw new ReviewError('Expected owner, repository and a positive integer PR number.', ErrorCodes.INVALID_CONFIG);
  }
}
export function summarize(fileReviews: ReviewReport['fileReviews']): ReviewReport['summary'] {
  return {
    totalFiles: fileReviews.length,
    overallScore: fileReviews.length ? Math.round(fileReviews.reduce((n, f) => n + f.codeQuality.overallScore, 0) / fileReviews.length) : 0,
    criticalIssues: fileReviews.reduce((n, f) => n + f.codeQuality.issues.filter(i => i.severity === 'critical').length, 0),
    highPriorityTests: fileReviews.reduce((n, f) => n + f.testCoverage.untestedPaths.filter(p => ['critical', 'high'].includes(p.priority)).length, 0),
    refactoringOpportunities: fileReviews.reduce((n, f) => n + f.refactorings.suggestions.length, 0)
  };
}
export function validateReport(output: unknown, owner: string, repo: string, number: number): ReviewReport {
  const parsed = ReviewReportSchema.safeParse(output);
  if (!parsed.success) throw new ReviewError('Invalid structured review output: ' + parsed.error.message, ErrorCodes.VALIDATION_FAILED);
  const report = parsed.data;
  if (report.pullRequest.owner !== owner || report.pullRequest.repo !== repo || report.pullRequest.number !== number)
    throw new ReviewError('Report refers to a different pull request.', ErrorCodes.VALIDATION_FAILED);
  const names = report.fileReviews.map(f => f.file);
  if (new Set(names).size !== names.length || report.fileReviews.some(f =>
    [f.codeQuality.file, f.testCoverage.file, f.refactorings.file].some(name => name !== f.file))) {
    throw new ReviewError('Duplicate or mismatched file results.', ErrorCodes.VALIDATION_FAILED);
  }
  report.summary = summarize(report.fileReviews);
  return report;
}
export class CodeReviewOrchestrator {
  private limiter: RateLimiter;
  constructor(private options: OrchestratorOptions = {}) {
    this.limiter = new RateLimiter(options.rateLimits);
    for (const [name, value] of Object.entries(options)) {
      if (typeof value === 'number' && (!Number.isFinite(value) || value <= 0))
        throw new ReviewError('Invalid option: ' + name, ErrorCodes.INVALID_CONFIG);
    }
  }
  async reviewPullRequest(owner: string, repo: string, prNumber: number): Promise<ReviewReport> {
    validatePullRequest(owner, repo, prNumber);
    const config = validateEnvironment();
    const started = Date.now();
    logger.info('Review started', { owner, repo, prNumber, authMethod: config.authMethod });
    const report = await withRetry(() => withRateLimit(this.limiter, async () => {
      const abortController = new AbortController();
      const timer = setTimeout(() => abortController.abort(), this.options.timeoutMs ?? 600000);
      try {
        const allowedTools = ['Task', 'Read', 'Glob', 'Grep', 'Skill', ...githubReadTools, 'mcp__eslint__lint-files'];
        const sdkOptions: Options = {
          model: config.model, cwd: config.projectRoot,
          env: { ...buildSdkEnv(), CLAUDE_CODE_USE_BEDROCK: config.authMethod === 'bedrock' ? '1' : '0' },
          agents, allowedTools, disallowedTools: ['Bash', 'Write', 'Edit', 'NotebookEdit', 'WebFetch', 'WebSearch'],
          permissionMode: 'default',
          canUseTool: async () => ({ behavior: 'deny', message: 'Only explicitly allowed review tools may be used.' }),
          settingSources: ['project'], strictMcpConfig: true,
          mcpServers: createMcpServersConfig(), maxTurns: this.options.maxTurns ?? 100,
          maxBudgetUsd: this.options.maxBudgetUsd ?? 5, maxThinkingTokens: 4096,
          outputFormat: { type: 'json_schema', schema: ReviewReportJSONSchema },
          systemPrompt: ORCHESTRATOR_PROMPT, abortController
        };
        let output: unknown;
        const invoked = new Set<string>();
        const stream = query({
          prompt: 'Review this pull request using all three agents: ' + JSON.stringify({ owner, repo, number: prNumber }),
          options: sdkOptions
        });
        for await (const message of stream) {
          this.trackAgents(message, invoked);
          if (message.type === 'result') {
            if (message.subtype !== 'success' || message.is_error)
              throw new ReviewError('Review did not complete successfully.', ErrorCodes.AGENT_FAILED);
            output = message.structured_output;
          }
        }
        if (output === undefined)
          throw new ReviewError('SDK returned no structured_output.', ErrorCodes.STRUCTURED_OUTPUT_FAILED);
        const validated = validateReport(output, owner, repo, prNumber);
        if (validated.fileReviews.length && Object.keys(agents).some(name => !invoked.has(name)))
          throw new ReviewError('Not all three agents were invoked; refusing an incomplete report.', ErrorCodes.AGENT_FAILED);
        return validated;
      } catch (error) {
        if (abortController.signal.aborted) throw new ReviewError('Review timed out and was cancelled.', ErrorCodes.AGENT_TIMEOUT);
        throw error;
      } finally { clearTimeout(timer); }
    }), this.options.maxAttempts ?? 3);
    report.metadata = {
      analyzedAt: new Date().toISOString(), duration: Date.now() - started,
      agentVersions: Object.fromEntries(Object.keys(agents).map(name => [name, '1.0.0']))
    };
    logger.info('Review completed', { owner, repo, prNumber, files: report.summary.totalFiles, duration: report.metadata.duration });
    return report;
  }
  private trackAgents(message: SDKMessage, invoked: Set<string>): void {
    if (message.type !== 'assistant') return;
    for (const block of message.message.content) {
      if (block.type !== 'tool_use' || block.name !== 'Task') continue;
      const input = block.input as Record<string, unknown>;
      if (typeof input.subagent_type === 'string') {
        invoked.add(input.subagent_type);
        logger.info('Subagent invoked', { agent: input.subagent_type });
      }
    }
  }
}
export { CodeReviewOrchestrator as Orchestrator };


