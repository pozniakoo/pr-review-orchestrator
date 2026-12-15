# Report provenance and editorial review

The reports originate in successful Claude Agent SDK runs against the real course PRs.
PR #1 was rerun after tightening prompts to reduce speculative findings. All accepted runs invoked
code-quality-analyzer, test-coverage-analyzer and refactoring-suggester and returned structured output.

The final deliverables are **source-reviewed reports, not untouched raw model transcripts**.
Codex checked the head-revision source and performed the corrections below. Unsupported claims were
removed or qualified, test gaps were consolidated, and source references were corrected. The
model-supplied per-file quality scores were retained; summary counts were recomputed by application code.
JSON, Markdown and HTML were regenerated together and validated for consistency.
Raw unedited responses remain in the private working directory and are not represented as final reports.
No test execution or actual payment processing is claimed.

## PR #1

Used the successful refined Claude run for PR #1. Corrected source line references against the head revision. Removed unsupported hypothetical output-context and nonexistent trailing-whitespace findings. Clarified observable tests and the persistence-stub limitation. Retained the model quality score of 88.

## PR #2

Corrected added-function/query line references. Retained all three substantive SQL-injection findings. Removed unevidenced endpoint/driver/error-disclosure assumptions and the educational vulnerability-comment objection. Restricted test gaps to new functions. Clarified that TypeScript types do not provide runtime input validation. Retained model quality score 12.

## PR #3

Corrected locations against the head source and merged duplicated test paths into six public-behavior cases. Removed unsupported PCI-scope/CVV-storage assertions, hypothetical gateway charges and speculative logging/schema changes. Corrected the price-rounding example, distinguished simulated payment records from external charges and retained the model quality score of 22.
