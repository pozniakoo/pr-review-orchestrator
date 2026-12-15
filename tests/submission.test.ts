import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './fixture.js';
import { saveReports, reportBaseName } from '../src/utils/report-files.js';
import { verifySubmission, SUBMISSION } from '../src/submission.js';
import { summarize } from '../src/orchestrator.js';
const directories: string[] = [];
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))); });
async function directory() {
  const path = await mkdtemp(join(tmpdir(), 'review-test-')); directories.push(path); return path;
}
async function populate(path: string) {
  for (const number of SUBMISSION.numbers) {
    const report = fixture();
    report.pullRequest = { owner: SUBMISSION.owner, repo: SUBMISSION.repo, number };
    report.summary = summarize(report.fileReviews);
    await saveReports(report, path);
  }
}
describe('Submission output', () => {
  it('writes and verifies exactly nine files from three synthetic test reports', async () => {
    const path = await directory(); await populate(path);
    expect(await readdir(path)).toHaveLength(9);
    await expect(verifySubmission(path)).resolves.toBeUndefined();
  });
  it('fails when any required file is missing', async () => {
    await expect(verifySubmission(await directory())).rejects.toThrow('npm run reports:generate');
  });
  it('rejects inconsistent rendered reports', async () => {
    const path = await directory(); await populate(path);
    const base = reportBaseName(SUBMISSION.owner, SUBMISSION.repo, 2);
    await writeFile(join(path, base + '.md'), 'empty placeholder');
    await expect(verifySubmission(path)).rejects.toThrow('Markdown/HTML');
  });
  it('rejects empty analysis and invalid JSON', async () => {
    const path = await directory(); await populate(path);
    const base = reportBaseName(SUBMISSION.owner, SUBMISSION.repo, 1);
    const raw = JSON.parse(await readFile(join(path, base + '.json'), 'utf8'));
    raw.fileReviews = [];
    await writeFile(join(path, base + '.json'), JSON.stringify(raw));
    await expect(verifySubmission(path)).rejects.toThrow('no populated');
    await writeFile(join(path, base + '.json'), '{');
    await expect(verifySubmission(path)).rejects.toThrow();
  });
});

