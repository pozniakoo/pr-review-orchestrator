import 'dotenv/config';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CodeReviewOrchestrator, validatePullRequest } from './orchestrator.js';
import { saveReports, reportBaseName } from './utils/report-files.js';
import { formatError } from './utils/error-handler.js';
import { validateEnvironment } from './config/env.js';
import { logger } from './utils/logger.js';

export async function main(args = process.argv.slice(2)): Promise<void> {
  if (args.length === 1 && ['--help', '-h'].includes(args[0]!)) {
    console.log('Usage: npm run dev -- <owner> <repo> <pr-number>'); return;
  }
  const [owner, repo, number] = args;
  if (args.length !== 3 || !owner || !repo || !number || !/^[1-9][0-9]*$/.test(number))
    throw new Error('Usage: npm run dev -- <owner> <repo> <pr-number>');
  validatePullRequest(owner, repo, Number(number));
  const config = validateEnvironment();
  logger.info('Authentication configured', { method: config.authMethod });
  if (!process.env.GITHUB_TOKEN?.trim())
    logger.warn('Using anonymous GitHub access. Set GITHUB_TOKEN if the API rate limit is reached.');
  const report = await new CodeReviewOrchestrator().reviewPullRequest(owner, repo, Number(number));
  await saveReports(report);
  const base = reportBaseName(owner, repo, Number(number));
  console.log('Reports saved to reports/' + base + '.{json,md,html}');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(formatError(error)); process.exitCode = 1; });
}


