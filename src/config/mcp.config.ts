import type { McpServerConfig } from '@anthropic-ai/claude-agent-sdk';
/** Build lazily so dotenv loads before credentials are read. */
export function createMcpServersConfig(): Record<string, McpServerConfig> {
  return {
    github: { type: 'stdio', command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-github@2025.4.8'],
      env: { GITHUB_PERSONAL_ACCESS_TOKEN: process.env.GITHUB_TOKEN || '' } },
    eslint: { type: 'stdio', command: 'npx', args: ['-y', '@eslint/mcp@0.2.0'], env: {} }
  };
}
export const mcpServersConfig = createMcpServersConfig();
export const githubReadTools = [
  'mcp__github__get_pull_request', 'mcp__github__get_pull_request_files',
  'mcp__github__get_file_contents'
];


