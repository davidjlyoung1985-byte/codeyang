/**
 * Timeline helpers for the web console — pure functions, no React.
 */
import type { HistoryMessage } from './protocol';

export type ToolStatus = 'running' | 'done' | 'error';

export type TimelineItem =
  | {
      kind: 'message';
      id: string;
      role: 'user' | 'assistant' | 'system';
      content: string;
      isError?: boolean;
    }
  | {
      kind: 'tool';
      id: string;
      name: string;
      args: string;
      status: ToolStatus;
      output?: string;
    };

let counter = 0;

function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

export function formatJson(value: unknown): string {
  if (value === undefined) return '';
  try {
    return JSON.stringify(value, null, 2) ?? '';
  } catch {
    return String(value);
  }
}

export function truncate(text: string, max = 4000): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n…（已截断，共 ${text.length} 字符）`;
}

/** Turn a persisted session's messages into timeline items for display. */
export function historyToTimeline(messages: HistoryMessage[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const m of messages) {
    if (m.role !== 'system' && m.content.trim()) {
      items.push({
        kind: 'message',
        id: nextId('hist'),
        role: m.role,
        content: m.content,
      });
    }
    if (m.toolCalls && m.toolCalls.length > 0) {
      for (const tc of m.toolCalls) {
        items.push({
          kind: 'tool',
          id: nextId('hist-tool'),
          name: tc.name,
          args: truncate(formatJson(tc.args)),
          status: 'done',
        });
      }
    }
    if (m.toolResults && m.toolResults.length > 0) {
      for (const tr of m.toolResults) {
        items.push({
          kind: 'tool',
          id: nextId('hist-tool'),
          name: tr.toolName ?? 'tool',
          args: '',
          status: tr.isError ? 'error' : 'done',
          output: truncate(tr.output),
        });
      }
    }
  }
  return items;
}

/** Create a fresh message item. */
export function messageItem(role: 'user' | 'assistant' | 'system', content: string, isError = false): TimelineItem {
  return { kind: 'message', id: nextId(role), role, content, isError };
}

/** Create a fresh tool item. */
export function toolItem(name: string, args: string, status: ToolStatus = 'running'): TimelineItem {
  return { kind: 'tool', id: nextId('tool'), name, args, status };
}
