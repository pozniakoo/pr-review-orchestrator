import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ReviewReport } from '../types/index.js';
import { ReportGenerator } from './report-generator.js';
import { validatePullRequest } from '../orchestrator.js';

export function reportBaseName(owner: string, repo: string, number: number): string {
  validatePullRequest(owner, repo, number);
  return owner + '_' + repo + '_' + number;
}
export async function saveReports(report: ReviewReport, directory = resolve('reports')): Promise<string[]> {
  const { owner, repo, number } = report.pullRequest;
  const base = reportBaseName(owner, repo, number);
  const generator = new ReportGenerator();
  await mkdir(directory, { recursive: true });
  const files: string[] = [];
  for (const [extension, content] of [
    ['json', generator.generateJSONReport(report)],
    ['md', generator.generateMarkdownReport(report)],
    ['html', generator.generateHTMLReport(report)]
  ] as const) {
    const path = resolve(directory, base + '.' + extension);
    await writeFile(path, content, 'utf8');
    files.push(path);
  }
  return files;
}

