import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { TEST_COVERAGE_PROMPT } from '../prompts/index.js';
import { githubReadTools } from '../config/mcp.config.js';
export const testCoverageAnalyzer: AgentDefinition = {
 description: 'Compare source with test assertions, estimate static coverage and suggest precise prioritized tests.', prompt: TEST_COVERAGE_PROMPT, model: 'inherit',
 tools: ['Read', 'Glob', 'Grep', 'Skill', ...githubReadTools]
};


