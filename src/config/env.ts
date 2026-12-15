import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ErrorCodes, ReviewError } from '../utils/error-handler.js';

export interface EnvironmentConfig {
  authMethod: 'anthropic' | 'bedrock';
  model: string;
  projectRoot: string;
}

/** Validates configuration without returning or logging credential values. */
export function validateEnvironment(env: NodeJS.ProcessEnv = process.env): EnvironmentConfig {
  const apiKey = Boolean(env.ANTHROPIC_API_KEY?.trim());
  const awsKey = Boolean(env.AWS_ACCESS_KEY_ID?.trim());
  const awsSecret = Boolean(env.AWS_SECRET_ACCESS_KEY?.trim());
  const bedrock = env.CLAUDE_CODE_USE_BEDROCK === '1' || (!apiKey && awsKey && awsSecret);
  if (bedrock) {
    if (!awsKey || !awsSecret)
      throw new ReviewError('Bedrock requires AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.', ErrorCodes.INVALID_CONFIG);
    if (!env.AWS_REGION?.trim())
      throw new ReviewError('Set AWS_REGION to your Bedrock region.', ErrorCodes.INVALID_CONFIG);
  } else if (!apiKey) {
    throw new ReviewError('Configure ANTHROPIC_API_KEY, or AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY + AWS_REGION for Bedrock. The training Vocareum workspace can provide API access.', ErrorCodes.MISSING_API_KEY);
  }
  const model = env.ANTHROPIC_MODEL?.trim();
  if (!model)
    throw new ReviewError('Set ANTHROPIC_MODEL: an Anthropic model ID (for example claude-sonnet-4-5-20250929) or your enabled Bedrock model/inference-profile ID (for example us.anthropic.claude-sonnet-4-5-20250929-v1:0).', ErrorCodes.INVALID_CONFIG);
  const projectRoot = resolve(env.PROJECT_ROOT?.trim() || '.');
  if (!existsSync(resolve(projectRoot, '.claude/skills')))
    throw new ReviewError('Set PROJECT_ROOT to the directory containing .claude/skills.', ErrorCodes.INVALID_CONFIG);
  if (env.REQUIRE_GITHUB_TOKEN === '1' && !env.GITHUB_TOKEN?.trim())
    throw new ReviewError('Set GITHUB_TOKEN for authenticated GitHub access, or disable REQUIRE_GITHUB_TOKEN for public repositories.', ErrorCodes.MISSING_GITHUB_TOKEN);
  return { authMethod: bedrock ? 'bedrock' : 'anthropic', model, projectRoot };
}
