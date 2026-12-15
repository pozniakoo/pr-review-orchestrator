import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CodeReviewOrchestrator, summarize, validateReport } from './orchestrator.js';
import { validateEnvironment } from './config/env.js';
import { saveReports, reportBaseName } from './utils/report-files.js';
import { ReportGenerator } from './utils/report-generator.js';
import { formatError } from './utils/error-handler.js';

export const SUBMISSION = { owner: 'udacity', repo: 'cd14715-simple-todo-app', numbers: [1, 2, 3] } as const;

async function readRequiredReport(path: string): Promise<string> {
  try { return await readFile(path, 'utf8'); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new Error('Missing report: ' + path + '. Configure API access and run npm run reports:generate first.');
    throw error;
  }
}

export async function verifySubmission(directory = resolve('reports')): Promise<void> {
  const generator = new ReportGenerator();
  for (const number of SUBMISSION.numbers) {
    const base = reportBaseName(SUBMISSION.owner, SUBMISSION.repo, number);
    const raw = JSON.parse(await readRequiredReport(resolve(directory, base + '.json')));
    const report = validateReport(raw, SUBMISSION.owner, SUBMISSION.repo, number);
    if (!report.fileReviews.length) throw new Error(base + ': no populated file reviews.');
    if (Object.entries(summarize(report.fileReviews)).some(([key, value]) => raw.summary[key] !== value))
      throw new Error(base + ': inconsistent summary metrics.');
    if (!Number.isFinite(Date.parse(report.metadata.analyzedAt)))
      throw new Error(base + ': invalid analysis timestamp.');
    for (const review of report.fileReviews) {
      if (![review.codeQuality.summary, review.testCoverage.summary, review.refactorings.summary].every(s => s.trim().length > 0))
        throw new Error(base + ': a specialist summary is missing.');
    }
    const markdown = await readRequiredReport(resolve(directory, base + '.md'));
    const html = await readRequiredReport(resolve(directory, base + '.html'));
    if (markdown !== generator.generateMarkdownReport(report) || html !== generator.generateHTMLReport(report))
      throw new Error(base + ': Markdown/HTML must match the validated JSON; regenerate the reports.');
  }
}
export async function generateSubmission(directory = resolve('reports')): Promise<void> {
  validateEnvironment();
  // Reuse one orchestrator so review admissions share a limiter across all three PRs.
  const orchestrator = new CodeReviewOrchestrator();
  for (const number of SUBMISSION.numbers) {
    console.log('Analyzing ' + SUBMISSION.owner + '/' + SUBMISSION.repo + ' #' + number);
    const report = await orchestrator.reviewPullRequest(SUBMISSION.owner, SUBMISSION.repo, number);
    await saveReports(report, directory);
  }
  await verifySubmission(directory);
  console.log('Generated and validated all 9 required report files.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const run = process.argv[2] === '--verify' ? verifySubmission : generateSubmission;
  run().catch(error => {
    console.error('Submission check failed: ' + formatError(error));
    process.exitCode = 1;
  });
}

