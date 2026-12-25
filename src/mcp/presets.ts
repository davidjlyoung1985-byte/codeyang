/**
 * Known MCP integrations codeyang can register with one command.
 *
 * A preset only records what is needed to launch an external MCP server as a stdio
 * child process, plus where the project and its licence come from. Nothing here is
 * vendored: the server keeps running from its own package, so its licence and its
 * upgrade cadence stay with its authors.
 */
import type { McpServerConfig } from './types.js';

export interface McpPresetAttribution {
  project: string;
  license: string;
  url: string;
}

export interface McpPreset {
  /** Server name used under `mcpServers` in ~/.codeyang/config.json. */
  name: string;
  title: string;
  description: string;
  config: McpServerConfig;
  /** A runtime or tool the server needs on this machine, when it needs one. */
  requires?: string;
  /** Where its tools come from, for the docs and for `/mcp preset`. */
  attribution?: McpPresetAttribution;
  /** Extra launch commands people can use instead of the default one. */
  alternatives?: { label: string; config: McpServerConfig }[];
}

/**
 * The presets. Each config was taken from the project's own published metadata, not guessed:
 * `claude-mem` from its `server.json` (npm package, stdio transport, argument `mcp`).
 */
export const MCP_PRESETS: Record<string, McpPreset> = {
  'claude-mem': {
    name: 'claude-mem',
    title: 'claude-mem',
    description:
      'Persistent memory across sessions: captures session observations, compresses them and serves them back through recall/search tools.',
    config: {
      command: 'npx',
      args: ['-y', 'claude-mem@latest', 'mcp'],
      transport: 'stdio',
      description: 'claude-mem stdio MCP server (persistent memory)',
    },
    requires: 'Bun >= 1.2.16 (claude-mem stores its data with bun:sqlite)',
    attribution: {
      project: 'Claude-Mem',
      license: 'Apache-2.0',
      url: 'https://github.com/thedotmack/claude-mem',
    },
    alternatives: [
      {
        label: 'bunx',
        config: {
          command: 'bunx',
          args: ['claude-mem', 'mcp'],
          transport: 'stdio',
          description: 'claude-mem stdio MCP server, launched with Bun',
        },
      },
    ],
  },
};

/** The preset for `name`, or undefined when there is none. */
export function getPreset(name: string): McpPreset | undefined {
  return MCP_PRESETS[name];
}

/** Preset names, for listing. */
export function presetNames(): string[] {
  return Object.keys(MCP_PRESETS);
}

/**
 * Build a server config for a preset, optionally choosing one of its alternatives by label.
 * Returns undefined when the preset or the alternative is unknown. The result is a deep copy, so a caller that edits
 * it (adding an env var, say) cannot change what the next caller gets.
 */
export function presetConfig(name: string, alternative?: string): McpServerConfig | undefined {
  const preset = MCP_PRESETS[name];
  if (!preset) return undefined;
  const source = alternative ? preset.alternatives?.find((item) => item.label === alternative)?.config : preset.config;
  if (!source) return undefined;
  return {
    ...source,
    ...(source.args ? { args: [...source.args] } : {}),
    ...(source.env ? { env: { ...source.env } } : {}),
  };
}
