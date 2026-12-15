import type { ReviewReport } from '../src/types/index.js';
/** Synthetic unit-test data; never a report from a live PR. */
export function fixture(): ReviewReport {
  return {
    pullRequest: { owner: 'octocat', repo: 'Hello-World', number: 1 },
    fileReviews: [{
      file: 'src/user.ts',
      codeQuality: { file: 'src/user.ts', issues: [{
        line: 12, severity: 'critical', category: 'security',
        description: 'Untrusted SQL input.', suggestion: 'Bind parameters.'
      }], overallScore: 60, summary: 'Synthetic quality analysis.' },
      testCoverage: { file: 'src/user.ts', hasTests: false, testFiles: [],
        untestedPaths: [{ type: 'branch', location: 'loadUser:12', priority: 'high',
          reasoning: 'Failure path has no assertion.', suggestedTest: 'Reject fetch and assert propagation.' }],
        coverageEstimate: 0, summary: 'Static estimate. Tests not run.' },
      refactorings: { file: 'src/user.ts', suggestions: [], summary: 'No structural improvement.' }
    }],
    summary: { totalFiles: 999, overallScore: 50, criticalIssues: 999, highPriorityTests: 999, refactoringOpportunities: 999 },
    recommendations: [{ priority: 'critical', category: 'security', description: 'Bind parameters.', files: ['src/user.ts'] }],
    metadata: { analyzedAt: '2026-01-01T00:00:00Z', duration: 1, agentVersions: {} }
  };
}

