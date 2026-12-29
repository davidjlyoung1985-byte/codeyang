/**
 * Web console protocol — shared shapes between `web/client` and
 * `web/server/index.ts`.
 *
 * Server → client events are loose (unknown extra fields are ignored) and
 * client → server messages are listed explicitly below.
 */

export interface SessionSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface QuestionOption {
  label: string;
  description: string;
}

export interface HistoryMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls?: Array<{ id: string; name: string; args: Record<string, unknown> }>;
  toolResults?: Array<{ toolUseId: string; toolName?: string; output: string; isError: boolean }>;
}

export type ServerEvent =
  | { type: 'connected'; message?: string; sessionId?: string | null }
  | { type: 'assistant_text'; text?: string }
  | { type: 'assistant_delta'; text?: string }
  | { type: 'thinking_delta'; text?: string }
  | { type: 'tool_batch'; total: number }
  | { type: 'tool_call'; toolName: string; args?: Record<string, unknown> }
  | { type: 'tool_result'; toolName: string; result?: string; isError?: boolean }
  | { type: 'question'; question: string; options?: QuestionOption[] }
  | { type: 'permission_request'; id: string; question: string; timeoutMs?: number }
  | { type: 'status'; status: string }
  | { type: 'error'; error: string }
  | { type: 'session_saved'; sessionId: string }
  | { type: 'sessions'; sessions: SessionSummary[] }
  | { type: 'session_loaded'; session: SessionSummary; messages: HistoryMessage[] };

export type ClientMessage =
  | { type: 'prompt'; prompt: string }
  | { type: 'answer'; answer: string }
  | { type: 'cancel' }
  | { type: 'reset' }
  | { type: 'list_sessions' }
  | { type: 'load_session'; id: string }
  | { type: 'permission_response'; id: string; decision: 'allow' | 'allow-session' | 'deny' };
