import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { CODE_QUALITY_PROMPT } from '../prompts/index.js';
import { githubReadTools } from '../config/mcp.config.js';
export const codeQualityAnalyzer: AgentDefinition = {
 description: 'Analyze security, performance, correctness and maintainability using skills and optional ESLint evidence.', prompt: CODE_QUALITY_PROMPT, model: 'inherit',
 tools: ['Read', 'Glob', 'Grep', ...githubReadTools, 'Skill', 'mcp__eslint__lint-files']
};


