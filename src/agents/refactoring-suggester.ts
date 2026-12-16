import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { REFACTORING_PROMPT } from '../prompts/index.js';
import { githubReadTools } from '../config/mcp.config.js';
export const refactoringSuggester: AgentDefinition = {
 description: 'Suggest behavior-preserving refactorings with concrete before/after code and benefits.', prompt: REFACTORING_PROMPT, model: 'inherit',
 tools: ['Read', 'Glob', 'Grep', 'Skill', ...githubReadTools]
};


