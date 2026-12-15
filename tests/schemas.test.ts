import { describe, expect, it } from 'vitest';
import { CodeQualityResultSchema, TestCoverageResultSchema, RefactoringSuggestionSchema,
  ReviewReportSchema, ReviewReportJSONSchema } from '../src/types/index.js';
import { fixture } from './fixture.js';
describe('Schema validation', () => {
  it('accepts valid results from all three specialists and the complete report', () => {
    const report = fixture(); const file = report.fileReviews[0]!;
    expect(CodeQualityResultSchema.safeParse(file.codeQuality).success).toBe(true);
    expect(TestCoverageResultSchema.safeParse(file.testCoverage).success).toBe(true);
    expect(RefactoringSuggestionSchema.safeParse(file.refactorings).success).toBe(true);
    expect(ReviewReportSchema.safeParse(report).success).toBe(true);
  });
  it.each([-1, 101, NaN])('rejects quality score %s', score => {
    const result = fixture().fileReviews[0]!.codeQuality; result.overallScore = score;
    expect(CodeQualityResultSchema.safeParse(result).success).toBe(false);
  });
  it('rejects incomplete reports, invalid issue enums and undefined sections', () => {
    expect(ReviewReportSchema.safeParse({ pullRequest: {} }).success).toBe(false);
    const result = fixture().fileReviews[0]!.codeQuality;
    expect(CodeQualityResultSchema.safeParse({ ...result, issues: [{ ...result.issues[0], severity: 'urgent' }] }).success).toBe(false);
    expect(ReviewReportSchema.safeParse({ ...fixture(), fileReviews: undefined }).success).toBe(false);
  });
  it('exports a populated JSON Schema with required result sections', () => {
    expect(ReviewReportJSONSchema.type).toBe('object');
    expect(ReviewReportJSONSchema.required).toEqual(expect.arrayContaining(['pullRequest', 'fileReviews', 'summary', 'metadata']));
  });
});

