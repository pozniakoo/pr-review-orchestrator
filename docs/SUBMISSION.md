# Submission requirements

| Course criterion | Implementation |
| --- | --- |
| Credentials loaded from environment, Anthropic/AWS validation | src/config/env.ts, src/main.ts, src/utils/sdk-env.ts |
| GitHub and ESLint MCP configuration | src/config/mcp.config.ts |
| Three AgentDefinition subagents and least-privilege tools | src/agents/ |
| Targeted prompts and output schemas | src/prompts/, src/types/ |
| Project skills invoked by quality agent | .claude/skills/, code-quality-analyzer.prompt.ts |
| query(), Task, agent registration, structured output | src/orchestrator.ts |
| Zod validation and aggregation | validateReport(), summarize() |
| Exponential backoff with jitter and timeout wrapper | src/utils/error-handler.ts |
| 60-second sliding window, request/token/concurrency limits | src/utils/rate-limiter.ts |
| CLI argument checks and friendly errors | src/main.ts |
| Three detailed output formats | src/utils/report-generator.ts, report-files.ts |
| Unit tests for schemas and utilities | tests/schemas.test.ts, utilities.test.ts |
| Opt-in real PR integration test | tests/live.integration.test.ts |
| Generate the 3 course PRs and verify 9 files | src/submission.ts |

## Completed evidence

All three course PRs completed actual Claude Agent SDK review sessions, with all three specialist
agent types observed in each accepted session. The nine report files are present and validated.
Source-level editorial corrections are documented in REPORT_REVIEW.md; runtime evidence is in LIVE_RUN.json.
Coverage remains a static estimate, and target-repository tests were not run.

The course targets were independently confirmed accessible on 2026-12-14:

| PR | Head revision observed |
| --- | --- |
| [#1](https://github.com/udacity/cd14715-simple-todo-app/pull/1) | 8965987a2891f5d0cbfc6b6ebe107d2f27b08f24 |
| [#2](https://github.com/udacity/cd14715-simple-todo-app/pull/2) | cc92021e779138b004229e2347c965c92007a4af |
| [#3](https://github.com/udacity/cd14715-simple-todo-app/pull/3) | 2965a4a9f1912db9d69f40c86c9d20b346e308ef |

Always fetch current PR metadata when generating reports; these observations are not a replacement
for live source/context retrieval.

## Before upload

1. The included reports are ready for inspection. Configure valid API or Bedrock credentials only if regenerating them.
2. Run npm ci, npm run lint, npm test and npm run build.
3. Run npm run reports:generate and npm run reports:verify.
4. Inspect the JSON findings, file/line references, test suggestions and refactoring examples.
5. Open each HTML file in a browser and inspect the Markdown.
6. Include all nine report files with the source code. Exclude .env, node_modules and logs.
7. Upload the ZIP, or publish the repository and connect GitHub to the training account.

The final package includes all nine reports. Visual preview through the automation browser was unavailable; open the HTML files locally before upload.

