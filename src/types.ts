export interface ToolResult {
  /** The tool_use_id from the assistant's tool_use block this result corresponds to */
  toolUseId: string;
  /** Tool name (for debugging/display purposes) */
  toolName?: string;
  input: unknown;
  output: string;
  isError: boolean;
}

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface Session {
  /** Schema version for forward/backward compatibility */
  schemaVersion: number;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<string>;
}

/**
 * Result of a low-level tool execution (shell commands today).
 *
 * Deliberately narrower than {@link ToolResult}: shell tools produce only text
 * plus a success flag, and the flag is what the model needs in order to react
 * to a non-zero exit code. `exitCode` is optional because sandboxed runs may
 * not expose it separately (it is already folded into `output`).
 */
export interface ToolExecutionResult {
  /** Combined stdout/stderr, already truncated for the model's context window. */
  output: string;
  /** True when the command failed (non-zero exit, timeout, spawn error). */
  isError: boolean;
  /** Raw process exit code, when the platform layer knows it. */
  exitCode?: number;
}

export type ToolChoice = 'auto' | 'any' | 'none';
