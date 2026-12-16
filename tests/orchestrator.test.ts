import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: vi.fn() }));
import { query } from '@anthropic-ai/claude-agent-sdk';
import { CodeReviewOrchestrator, summarize, validateReport } from '../src/orchestrator.js';
import { ReviewReportJSONSchema } from '../src/types/index.js';
import { fixture } from './fixture.js';

function stream(output: unknown, names = ['code-quality-analyzer', 'test-coverage-analyzer', 'refactoring-suggester']) {
  return (async function* () {
    for (const name of names) yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Task', input: { subagent_type: name } }] } };
    yield { type: 'result', subtype: 'success', is_error: false, structured_output: output };
  })();
}
beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'unit-test-placeholder');
  vi.stubEnv('ANTHROPIC_MODEL', 'unit-test-model');
  vi.stubEnv('PROJECT_ROOT', process.cwd());
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
describe('Orchestrator', () => {
  it('configures all agents, read-only MCP, skills, Task and structured output', async () => {
    vi.mocked(query).mockReturnValue(stream(fixture()) as ReturnType<typeof query>);
    const result = await new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1);
    const call = vi.mocked(query).mock.calls.at(-1)![0];
    expect(Object.keys(call.options!.agents!)).toHaveLength(3);
    expect(call.options!.allowedTools).toContain('Task');
    for (const agent of Object.values(call.options!.agents!)) {
      expect(agent.tools).toContain('Skill');
    }
    expect(call.options!.mcpServers!.github).toMatchObject({ type: 'stdio' });
    expect(call.options!.model).toBe('unit-test-model');
    expect(call.options!.settingSources).toEqual(['project']);
    expect(call.options!.outputFormat).toEqual({ type: 'json_schema', schema: ReviewReportJSONSchema });
    expect(await call.options!.canUseTool!('Bash', {}, {} as never)).toMatchObject({ behavior: 'deny' });
    expect(result.summary).toEqual({ totalFiles: 1, overallScore: 60, criticalIssues: 1, highPriorityTests: 1, refactoringOpportunities: 0 });
  });
  it('rejects invalid structured output', async () => {
    vi.mocked(query).mockReturnValue(stream({}) as ReturnType<typeof query>);
    await expect(new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
  it('requires all three agents to have been invoked', async () => {
    vi.mocked(query).mockReturnValue(stream(fixture(), ['code-quality-analyzer']) as ReturnType<typeof query>);
    await expect(new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1)).rejects.toMatchObject({ code: 'AGENT_FAILED' });
  });
  it('rejects an absent structured output', async () => {
    vi.mocked(query).mockReturnValue(stream(undefined) as ReturnType<typeof query>);
    await expect(new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1)).rejects.toMatchObject({ code: 'STRUCTURED_OUTPUT_FAILED' });
  });
  it('rejects unsuccessful SDK results', async () => {
    vi.mocked(query).mockReturnValue((async function* () {
      yield { type: 'result', subtype: 'error_max_turns', is_error: true };
    })() as ReturnType<typeof query>);
    await expect(new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1)).rejects.toMatchObject({ code: 'AGENT_FAILED' });
  });
  it('validates PR identity and filenames', () => {
    expect(() => validateReport(fixture(), 'different', 'Hello-World', 1)).toThrow('different pull request');
    const invalid = fixture(); invalid.fileReviews[0]!.testCoverage.file = 'other.ts';
    expect(() => validateReport(invalid, 'octocat', 'Hello-World', 1)).toThrow('mismatched');
  });
  it('handles a PR with no reviewable source files', () => {
    expect(summarize([])).toEqual({ totalFiles: 0, overallScore: 0, criticalIssues: 0, highPriorityTests: 0, refactoringOpportunities: 0 });
  });
  it('rejects missing credentials before starting an SDK session', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    await expect(new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1)).rejects.toMatchObject({ code: 'MISSING_API_KEY' });
  });
  it('rejects invalid PR arguments', async () => {
    await expect(new CodeReviewOrchestrator().reviewPullRequest('bad/owner', 'repo', -1)).rejects.toMatchObject({ code: 'INVALID_CONFIG' });
  });
  it('aborts an overdue SDK operation', async () => {
    vi.useFakeTimers();
    vi.mocked(query).mockImplementation(({ options }) => (async function* () {
      await new Promise((_, reject) => options!.abortController!.signal.addEventListener('abort', () => reject(new Error('aborted'))));
      yield {} as never;
    })() as ReturnType<typeof query>);
    try {
      const review = new CodeReviewOrchestrator({ timeoutMs: 100 }).reviewPullRequest('octocat', 'Hello-World', 1);
      const assertion = expect(review).rejects.toMatchObject({ code: 'AGENT_TIMEOUT' });
      await vi.advanceTimersByTimeAsync(100);
      await assertion;
    } finally { vi.useRealTimers(); }
  });
});

