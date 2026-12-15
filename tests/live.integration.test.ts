import 'dotenv/config';
import { expect, it } from 'vitest';
import { CodeReviewOrchestrator } from '../src/orchestrator.js';
import { ReviewReportSchema } from '../src/types/index.js';
// Explicit opt-in only: this calls real services and can consume API credit.
// Run with RUN_LIVE_TESTS=1 and valid environment configuration.
it.skipIf(process.env.RUN_LIVE_TESTS !== '1')('reviews the real course PR through Claude and GitHub MCP', async () => {
  const report = await new CodeReviewOrchestrator().reviewPullRequest('udacity', 'cd14715-simple-todo-app', 1);
  expect(ReviewReportSchema.safeParse(report).success).toBe(true);
  expect(report.fileReviews.length).toBeGreaterThan(0);
  expect(report.fileReviews.some(f => f.file === 'fixtures/clean-code.ts')).toBe(true);
}, 650000);

