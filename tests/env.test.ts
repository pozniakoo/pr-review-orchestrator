import { describe, expect, it } from 'vitest';
import { validateEnvironment } from '../src/config/env.js';
const common = { ANTHROPIC_MODEL: 'test-model', PROJECT_ROOT: process.cwd() };
describe('Environment validation', () => {
  it('accepts Anthropic configuration without exposing credentials', () => {
    const config = validateEnvironment({ ...common, ANTHROPIC_API_KEY: 'secret-placeholder' });
    expect(config.authMethod).toBe('anthropic');
    expect(JSON.stringify(config)).not.toContain('secret-placeholder');
  });
  it('accepts AWS credentials and requires a region', () => {
    const aws = { ...common, AWS_ACCESS_KEY_ID: 'placeholder', AWS_SECRET_ACCESS_KEY: 'placeholder' };
    expect(() => validateEnvironment(aws)).toThrow('AWS_REGION');
    expect(validateEnvironment({ ...aws, AWS_REGION: 'us-east-1' }).authMethod).toBe('bedrock');
  });
  it('rejects incomplete explicitly selected AWS authentication', () => {
    expect(() => validateEnvironment({ ...common, ANTHROPIC_API_KEY: 'placeholder', CLAUDE_CODE_USE_BEDROCK: '1' })).toThrow('AWS_ACCESS_KEY_ID');
  });
  it('rejects absent authentication', () => {
    expect(() => validateEnvironment(common)).toThrow('Configure ANTHROPIC_API_KEY');
  });
  it('provides model configuration instructions', () => {
    expect(() => validateEnvironment({ ANTHROPIC_API_KEY: 'placeholder', PROJECT_ROOT: process.cwd() })).toThrow('ANTHROPIC_MODEL');
  });
  it('rejects an invalid project root', () => {
    expect(() => validateEnvironment({ ...common, ANTHROPIC_API_KEY: 'placeholder', PROJECT_ROOT: './does-not-exist' })).toThrow('PROJECT_ROOT');
  });
  it('requires a GitHub token only when configured as mandatory', () => {
    expect(() => validateEnvironment({ ...common, ANTHROPIC_API_KEY: 'placeholder', REQUIRE_GITHUB_TOKEN: '1' })).toThrow('GITHUB_TOKEN');
  });
});

