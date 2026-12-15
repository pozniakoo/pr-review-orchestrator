import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../src/orchestrator.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/orchestrator.js')>();
  return { ...original, CodeReviewOrchestrator: vi.fn() };
});
vi.mock('../src/utils/report-files.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/utils/report-files.js')>();
  return { ...original, saveReports: vi.fn() };
});
import { main } from '../src/main.js';
import { CodeReviewOrchestrator } from '../src/orchestrator.js';
import { saveReports } from '../src/utils/report-files.js';
import { fixture } from './fixture.js';
beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'unit-test-placeholder');
  vi.stubEnv('ANTHROPIC_MODEL', 'test-model');
  vi.stubEnv('CLAUDE_CODE_USE_BEDROCK', '0');
  vi.stubEnv('PROJECT_ROOT', process.cwd());
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe('CLI', () => {
  it.each([[], ['owner'], ['owner','repo'], ['owner','repo','0'], ['owner','repo','-1'],
    ['owner','repo','1.5'], ['owner','repo','1junk'], ['owner','repo','1','extra']])('rejects invalid arguments %j', async (...args) => {
    await expect(main(args as string[])).rejects.toThrow('Usage');
    expect(CodeReviewOrchestrator).not.toHaveBeenCalled();
  });
  it('prints help without requiring authentication', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    await expect(main(['--help'])).resolves.toBeUndefined();
    expect(CodeReviewOrchestrator).not.toHaveBeenCalled();
  });
  it('reviews a validated target and saves its report', async () => {
    const report = fixture();
    const review = vi.fn().mockResolvedValue(report);
    vi.mocked(CodeReviewOrchestrator).mockImplementation(function () {
      return { reviewPullRequest: review } as unknown as CodeReviewOrchestrator;
    });
    await main(['octocat','Hello-World','1']);
    expect(review).toHaveBeenCalledWith('octocat','Hello-World',1);
    expect(saveReports).toHaveBeenCalledWith(report);
  });
  it('propagates review failure without saving a successful report', async () => {
    vi.mocked(CodeReviewOrchestrator).mockImplementation(function () {
      return { reviewPullRequest: vi.fn().mockRejectedValue(new Error('service unavailable')) } as unknown as CodeReviewOrchestrator;
    });
    await expect(main(['octocat','Hello-World','1'])).rejects.toThrow('service unavailable');
    expect(saveReports).not.toHaveBeenCalled();
  });
});

