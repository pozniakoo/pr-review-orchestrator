# Enterprise Multi-Agent Code Review Orchestrator

TypeScript CLI for reviewing GitHub pull requests with the Claude Agent SDK, three specialized
subagents, GitHub/ESLint MCP servers, skills and schema-validated reports.

Based on the [Udacity starter](https://github.com/udacity/cd14715-claude-code-classroom/tree/main/project/starter).
Original educational content notices are preserved in LICENSE.md.

## Submission status

Parts 1 and 2 are implemented. The three required PRs were reviewed successfully through the
Claude Agent SDK using the course proxy and claude-sonnet-4-6. All nine required report files
are included in reports/ and pass the submission verifier.
The reports received a subsequent source-level editorial review; see [review notes](docs/REPORT_REVIEW.md).
Synthetic unit-test fixtures are separate from these live-run deliverables.

## Setup

Requires Node.js 22+ with npm/npx.

```sh
npm ci
cp .env.example .env
```

PowerShell: `Copy-Item .env.example .env`.

Set PROJECT_ROOT to the absolute path of this directory. Configure one authentication method:

| Method | Required environment |
| --- | --- |
| Anthropic API / Vocareum proxy | ANTHROPIC_API_KEY, ANTHROPIC_MODEL |
| AWS Bedrock | AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, ANTHROPIC_MODEL |

For Bedrock, the application sets CLAUDE_CODE_USE_BEDROCK=1 in the SDK environment.
Temporary AWS credentials also need AWS_SESSION_TOKEN. To explicitly select Bedrock when both
methods are configured, set CLAUDE_CODE_USE_BEDROCK=1.

Model names must match the provider and your enabled access. The template uses claude-sonnet-4-6,
which was verified with the course proxy during the live run. Select an enabled model for your own provider.
Vocareum supplies its API key and base URL through the environment. With a personal Anthropic key,
leave ANTHROPIC_BASE_URL unset unless you deliberately use a proxy.
Never commit .env or credential values.

GITHUB_TOKEN is optional for public repositories and recommended for higher API limits.
Set REQUIRE_GITHUB_TOKEN=1 if authenticated access is mandatory.

## Generate the required submission reports

```sh
npm run reports:generate
npm run reports:verify
```

The first command sequentially reviews these three real course PRs using one shared orchestrator:

1. [PR #1: clean code fixture](https://github.com/udacity/cd14715-simple-todo-app/pull/1)
2. [PR #2: todo search](https://github.com/udacity/cd14715-simple-todo-app/pull/2)
3. [PR #3: premium subscriptions](https://github.com/udacity/cd14715-simple-todo-app/pull/3)

Each produces JSON, Markdown and HTML:

```text
reports/udacity_cd14715-simple-todo-app_1.{json,md,html}
reports/udacity_cd14715-simple-todo-app_2.{json,md,html}
reports/udacity_cd14715-simple-todo-app_3.{json,md,html}
```

The verifier requires all nine files, valid populated JSON, consistent summary metrics and Markdown/HTML
matching the JSON. It does not prove that the underlying findings are correct or that a live SDK
session occurred: inspect findings against the PR and retain real runtime logs for your own verification.
No placeholder reports are created when credentials or results are missing.

## Review a single PR

```sh
npm run dev -- udacity cd14715-simple-todo-app 1
npm run build
npm start -- udacity cd14715-simple-todo-app 1
```

Invalid arguments or missing credentials produce an actionable message and a nonzero exit code.
Successful runs save reports to reports/ and log their location. Runtime logs stay in logs/.
Reports are included by Git by default; logs, node_modules, dist and .env are ignored.

## Architecture

```text
main.ts / submission.ts
  -> validate arguments and environment
  -> CodeReviewOrchestrator
     -> rate admission + transient retry + cancellable timeout
     -> Claude query + read-only GitHub MCP
        -> Task: code-quality-analyzer (+ Skill, optional ESLint)
        -> Task: test-coverage-analyzer
        -> Task: refactoring-suggester
     -> JSON Schema output -> Zod safeParse -> identity/file validation
     -> verify all 3 agent types were invoked -> recompute summary metrics
  -> ReportGenerator -> JSON, Markdown, HTML
```

Agents inherit ANTHROPIC_MODEL. Prompts request parallel per-file delegation and instruct the model
to fetch all changed-file pages and source/tests at the PR head SHA.
Task invocations are observed in the SDK stream. A nonempty review is rejected if any of the three
agent types was never invoked. Scheduling and per-file delegation remain model-controlled;
unit tests do not establish that these occurred in a live session.

Quality analysis covers security, performance, correctness and maintainability.
Test analysis compares source with assertions and suggests concrete missing cases.
Refactoring analysis supplies behavior-preserving before/after suggestions.
The quality agent can invoke javascript-best-practices and security-analysis skills from .claude/skills.

GitHub MCP is pinned to the training-compatible @modelcontextprotocol/server-github@2025.4.8
(deprecated upstream). ESLint MCP is pinned to @eslint/mcp@0.2.0. Configurations use stdio/npx
and map GITHUB_TOKEN to GITHUB_PERSONAL_ACCESS_TOKEN. Only named read operations are allowed.
Repository content is untrusted data; shell, file-edit and GitHub mutation tools are not granted.

## Validation

```sh
npm run lint
npm test
npm run build
npm audit
```

The normal suite uses synthetic fixtures/mocked SDK messages and makes no live AI calls.
It covers schemas, CLI validation, both auth methods, required agent invocation, summary calculation,
missing results, cancellation, retry policy, sliding-window/concurrency/token reservations,
HTML escaping, report writing and the nine-file submission verifier.

An opt-in test in tests/live.integration.test.ts reviews the real course PR #1.
Set RUN_LIVE_TESTS=1 with working credentials to enable it. It consumes API credit.
Generating all three PR report sets also exercises the live end-to-end workflow.

See [verification evidence](docs/VALIDATION.md), [live-run evidence](docs/LIVE_RUN.json),
[report review notes](docs/REPORT_REVIEW.md) and [rubric mapping](docs/SUBMISSION.md).

## Operational limits

- Coverage is a static estimate. The tool does not run the target repository's tests.
- Remote source is fetched through GitHub. ESLint requires actual local PR files and an applicable
  configuration; unavailable linting must be disclosed.
- Defaults: 100 turns, 10-minute cancellation timeout, USD 5 SDK budget per attempt.
- Transient failures can retry up to three total attempts, potentially incurring additional API cost.
- Admission limits apply to whole SDK review attempts, not every internal SDK model/tool request.
  Token accounting reserves an estimate; provider-level quotas still apply.
- Timeouts abort the SDK query. Generic withTimeout races an arbitrary promise and cannot by itself
  cancel that promise; the orchestrator uses AbortController for cancellation.
- Failed or incomplete reviews raise clear errors. They are never replaced with synthetic successes.

## References

- [Claude Agent SDK TypeScript](https://platform.claude.com/docs/en/agent-sdk/typescript)
- [Structured outputs](https://platform.claude.com/docs/en/agent-sdk/structured-outputs)
- [ESLint MCP](https://eslint.org/docs/latest/use/mcp)
- [Official GitHub MCP server](https://github.com/github/github-mcp-server)
- [AWS Bedrock configuration](https://aws.amazon.com/blogs/machine-learning/supercharge-regulated-workloads-with-claude-code-and-amazon-bedrock/)


