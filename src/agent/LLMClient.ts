import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { convertToAnthropicMessages, convertToAnthropicTools, convertToOpenAIMessages } from './conversion-fns.js';
import {
  applyMessageCache,
  applyToolCache,
  buildCachedSystem,
  getPromptCacheOptions,
  stripCacheControl,
  type PromptCacheOptions,
} from './prompt-cache.js';
import { logger } from '../utils/logger.js';
import { CodeYangError, ErrorCode } from '../errors/index.js';

/** Shared retry wrapper for LLM API calls (handles rate limits and transient errors). */
async function withLLMRetry<T>(fn: () => Promise<T>, label: string, maxRetries = 3): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const isRetryable =
        err instanceof Error &&
        (err.message.includes('rate_limit') ||
          err.message.includes('Rate exceeded') ||
          err.message.includes('429') ||
          err.message.includes('529') ||
          err.message.includes('server error') ||
          err.message.includes('503') ||
          err.message.includes('timeout') ||
          err.message.includes('network') ||
          err.message.includes('ECONNRESET') ||
          err.message.includes('ETIMEDOUT') ||
          err.message.includes('Internal server error') ||
          err.message.includes('upstream_error'));

      if (attempt < maxRetries && isRetryable) {
        const delay = Math.min(1000 * Math.pow(2, attempt - 1), 15_000);
        logger.warn(
          `[LLMRetry] ${label} attempt ${attempt}/${maxRetries} failed: ${err.message}. Retrying in ${delay}ms...`,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw new CodeYangError(`${label} 在 ${maxRetries} 次重试后失败`, ErrorCode.LLM_API_ERROR, {
    context: { label, maxRetries },
    recoverable: false,
  });
}

export interface StreamEvent {
  type: 'text_delta' | 'thinking_delta' | 'tool_call_start' | 'tool_call_delta' | 'tool_call_end' | 'usage';
  text?: string;
  toolCallIndex?: number;
  toolCallId?: string;
  toolCallName?: string;
  toolCallArgs?: string;
  /** Token usage (emitted at end of stream) */
  inputTokens?: number;
  outputTokens?: number;
  /** Prompt-cache reads (billed at ~10% of input price). Absent when caching is off. */
  cacheReadTokens?: number;
  /** Prompt-cache writes (billed at ~125% of input price). Absent when caching is off. */
  cacheCreationTokens?: number;
}

export interface LLMMessage {
  role: 'user' | 'assistant';
  content:
    | string
    | Array<{
        type: 'text' | 'tool_use' | 'tool_result';
        text?: string;
        id?: string;
        name?: string;
        input?: unknown;
        tool_use_id?: string;
        content?: string;
        is_error?: boolean;
        /**
         * Prompt-cache breakpoint. Only meaningful for Anthropic-provider
         * requests; other providers ignore it (see prompt-cache.ts).
         */
        cache_control?: { type: 'ephemeral'; ttl?: '5m' | '1h' };
      }>;
}

export interface ToolSchema {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties?: unknown;
    required?: string[];
    [k: string]: unknown;
  };
}

export interface StreamResult {
  text: string;
  toolCalls: Array<{ id: string; name: string; input: Record<string, unknown> }>;
}

export interface StreamParams {
  model: string;
  maxTokens: number;
  temperature: number;
  system: string;
  messages: LLMMessage[];
  tools: ToolSchema[];
  /** Override prompt-cache behaviour; defaults to `getPromptCacheOptions()`. */
  cache?: PromptCacheOptions;
}

export interface LLMClient {
  stream(params: StreamParams): AsyncIterable<StreamEvent>;

  chat?(params: {
    model: string;
    maxTokens: number;
    messages: LLMMessage[];
    stream: boolean;
  }): Promise<{ content: string }>;
}

/**
 * Consume a stream into a complete result (non-streaming convenience).
 * Collects all text deltas and tool calls from the stream.
 */
export async function consumeStream(
  client: LLMClient,
  params: {
    model: string;
    maxTokens: number;
    temperature: number;
    system: string;
    messages: LLMMessage[];
    tools: ToolSchema[];
  },
): Promise<StreamResult> {
  const textParts: string[] = [];
  const toolCallsAccum: Map<number, { id?: string; name?: string; args: string }> = new Map();
  const toolCalls: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

  for await (const event of client.stream(params)) {
    if (event.type === 'text_delta' && event.text) {
      textParts.push(event.text);
    } else if (event.type === 'tool_call_start') {
      toolCallsAccum.set(event.toolCallIndex!, {
        id: event.toolCallId,
        name: event.toolCallName,
        args: '',
      });
    } else if (event.type === 'tool_call_delta') {
      const accum = toolCallsAccum.get(event.toolCallIndex!);
      if (accum) accum.args += event.toolCallArgs || '';
    } else if (event.type === 'tool_call_end') {
      const accum = toolCallsAccum.get(event.toolCallIndex!);
      if (accum) {
        try {
          toolCalls.push({
            id: accum.id!,
            name: accum.name!,
            input: JSON.parse(accum.args || '{}'),
          });
        } catch {
          toolCalls.push({ id: accum.id!, name: accum.name!, input: {} });
        }
      }
    }
  }

  return { text: textParts.join(''), toolCalls };
}

export function createLLMClient(provider: string, apiKey: string, baseURL?: string): LLMClient {
  if (provider === 'deepseek') {
    return new AnthropicClient(apiKey, baseURL || 'https://api.deepseek.com/anthropic');
  }
  if (provider === 'openai' || provider === 'custom') {
    return new OpenAICompatClient(apiKey, baseURL || 'https://api.openai.com/v1');
  }
  // anthropic or any other provider
  return new AnthropicClient(apiKey, baseURL || 'https://api.anthropic.com/v1');
}

class AnthropicClient implements LLMClient {
  private client: Anthropic;

  constructor(apiKey: string, baseURL?: string) {
    const opts: ConstructorParameters<typeof Anthropic>[0] = { apiKey };
    if (baseURL) opts.baseURL = baseURL;
    this.client = new Anthropic(opts);
  }

  async chat(params: {
    model: string;
    maxTokens: number;
    messages: LLMMessage[];
    stream: boolean;
  }): Promise<{ content: string }> {
    const response = await withLLMRetry(
      () =>
        this.client.messages.create({
          model: params.model,
          max_tokens: params.maxTokens,
          messages: convertToAnthropicMessages(params.messages),
        }),
      'Anthropic chat',
    );

    const textBlock = response.content.find((block) => block.type === 'text');
    return { content: textBlock && 'text' in textBlock ? textBlock.text : '' };
  }

  async *stream(params: StreamParams): AsyncIterable<StreamEvent> {
    // Note: client.messages.stream() is synchronous (returns MessageStream, not a Promise),
    // so withLLMRetry is not applicable here. Transient errors during streaming
    // are caught by the caller's outer withRetry in Agent.ts.
    const cache = params.cache ?? getPromptCacheOptions();

    const buildRequest = (useCache: boolean) => {
      const effective: PromptCacheOptions = useCache ? cache : { ...cache, enabled: false, cacheMessages: false };
      const system = buildCachedSystem(params.system, effective);
      const messages = applyMessageCache(params.messages, effective);
      const tools = applyToolCache(params.tools, effective);
      return {
        model: params.model,
        max_tokens: params.maxTokens,
        temperature: params.temperature,
        system: system as string,
        messages: convertToAnthropicMessages(messages),
        tools: convertToAnthropicTools(tools),
      };
    };

    let stream: ReturnType<Anthropic['messages']['stream']>;
    try {
      stream = this.client.messages.stream(buildRequest(cache.enabled) as never);
    } catch (err) {
      // Some Anthropic-compatible gateways reject `cache_control` outright.
      // Retry once without it rather than failing the turn.
      if (!cache.enabled) throw err;
      logger.warn('[PromptCache] request rejected, retrying without cache_control:', err);
      stream = this.client.messages.stream(stripCacheControl(buildRequest(false)) as never);
    }

    let blockIdx = -1;
    const blocks: Array<{ type: string; id?: string; name?: string; input_json?: string }> = [];

    for await (const event of stream) {
      switch (event.type) {
        case 'content_block_start':
          blockIdx = event.index;
          blocks[blockIdx] = event.content_block as { type: string; id?: string; name?: string };
          if (event.content_block.type === 'tool_use') {
            yield {
              type: 'tool_call_start',
              toolCallIndex: blockIdx,
              toolCallId: event.content_block.id,
              toolCallName: event.content_block.name,
            };
          }
          break;

        case 'content_block_delta': {
          // The installed SDK predates extended-thinking types, so read the delta loosely.
          const delta = event.delta as
            { type?: string; text?: string; partial_json?: string; thinking?: string } | undefined;
          if (delta?.type === 'text_delta' && delta.text) {
            yield { type: 'text_delta', text: delta.text };
          } else if (delta?.type === 'input_json_delta' && delta.partial_json) {
            blocks[blockIdx].input_json = (blocks[blockIdx].input_json || '') + delta.partial_json;
            yield {
              type: 'tool_call_delta',
              toolCallIndex: blockIdx,
              toolCallArgs: delta.partial_json,
            };
          } else if (delta?.type === 'thinking_delta' && delta.thinking) {
            // Reasoning models (e.g. deepseek-v4-*) stream chain-of-thought here.
            // Surface it instead of silently dropping it.
            yield { type: 'thinking_delta', text: delta.thinking };
          }
          break;
        }

        case 'content_block_stop':
          if (blocks[blockIdx]?.type === 'tool_use') {
            yield {
              type: 'tool_call_end',
              toolCallIndex: blockIdx,
              toolCallId: blocks[blockIdx].id,
              toolCallArgs: blocks[blockIdx].input_json || '{}',
            };
          }
          break;

        case 'message_start':
          {
            // The SDK's published MessageUsage predates prompt caching, so read
            // the cache counters loosely instead of dropping them.
            const usage = event.message.usage as typeof event.message.usage & {
              cache_read_input_tokens?: number | null;
              cache_creation_input_tokens?: number | null;
            };
            const cacheRead = usage.cache_read_input_tokens ?? undefined;
            const cacheCreate = usage.cache_creation_input_tokens ?? undefined;
            yield {
              type: 'usage',
              inputTokens: usage.input_tokens,
              outputTokens: usage.output_tokens,
              ...(cacheRead !== undefined ? { cacheReadTokens: cacheRead } : {}),
              ...(cacheCreate !== undefined ? { cacheCreationTokens: cacheCreate } : {}),
            };
          }
          break;

        case 'message_delta':
          if (event.usage) {
            yield {
              type: 'usage',
              // message_delta only has output_tokens, not input_tokens
              outputTokens: event.usage.output_tokens ?? 0,
            };
          }
          break;
      }
    }
  }
}

class OpenAICompatClient implements LLMClient {
  private client: OpenAI;

  constructor(apiKey: string, baseURL: string) {
    this.client = new OpenAI({ apiKey, baseURL });
  }

  async chat(params: {
    model: string;
    maxTokens: number;
    messages: LLMMessage[];
    stream: boolean;
  }): Promise<{ content: string }> {
    const response = await withLLMRetry(
      () =>
        this.client.chat.completions.create({
          model: params.model,
          max_tokens: params.maxTokens,
          messages: convertToOpenAIMessages(params.messages),
          stream: false,
        }),
      'OpenAI chat',
    );

    return { content: response.choices[0]?.message?.content || '' };
  }

  async *stream(params: StreamParams): AsyncIterable<StreamEvent> {
    // OpenAI-compatible endpoints cache stable prefixes automatically; there is
    // no cache_control field to send, so `params.cache` is intentionally unused.
    const openaiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [{ role: 'system', content: params.system }];

    for (const msg of params.messages) {
      if (typeof msg.content === 'string') {
        // Plain text message — push as-is
        openaiMessages.push({ role: msg.role, content: msg.content });
        continue;
      }

      const textBlocks = msg.content.filter((b): b is { type: 'text'; text: string } => b.type === 'text');
      const toolUseBlocks = msg.content.filter((b: { type: string }) => b.type === 'tool_use');
      const toolResultBlocks = msg.content.filter((b: { type: string }) => b.type === 'tool_result');

      // Assistant with tool_use → OpenAI tool_calls format
      if (msg.role === 'assistant' && toolUseBlocks.length > 0) {
        openaiMessages.push({
          role: 'assistant',
          content: textBlocks.map((b) => b.text).join('\n') || null,
          tool_calls: toolUseBlocks.map((tc) => ({
            id: tc.id!,
            type: 'function' as const,
            function: { name: tc.name!, arguments: JSON.stringify(tc.input || {}) },
          })),
        });
        continue;
      }

      // User with tool_result → OpenAI tool role messages
      // IMPORTANT: tool role messages MUST immediately follow the assistant
      // that declared the tool_calls. Never insert a user message between them.
      if (toolResultBlocks.length > 0) {
        for (const tr of toolResultBlocks) {
          openaiMessages.push({
            role: 'tool',
            tool_call_id: tr.tool_use_id!,
            content: tr.content || '',
          });
        }
        // Any text blocks in the same user message are auxiliary (system notices).
        // They should NOT be pushed as a separate user message here, because
        // that would break the assistant(tool_calls) → tool(results) ordering.
        // If there's meaningful text content, emit it as a user message after
        // all tool results.
        if (textBlocks.length > 0 && toolResultBlocks.length === 0) {
          openaiMessages.push({ role: 'user', content: textBlocks.map((b) => b.text).join('\n') });
        }
        continue;
      }

      // Plain user/assistant with text only
      if (textBlocks.length > 0) {
        openaiMessages.push({ role: msg.role, content: textBlocks.map((b) => b.text).join('\n') });
      }
    }

    const stream = await withLLMRetry(
      () =>
        this.client.chat.completions.create({
          model: params.model,
          max_tokens: params.maxTokens,
          temperature: params.temperature,
          messages: openaiMessages,
          tools: params.tools.map((t) => ({
            type: 'function' as const,
            function: {
              name: t.name,
              description: t.description,
              parameters: t.input_schema,
            },
          })),
          stream: true,
        }),
      'OpenAI stream',
    );

    const toolCallsAccum: Map<number, { id?: string; name?: string; args: string }> = new Map();

    for await (const chunk of stream) {
      // Check for usage info (sent in the final chunk when stream_options.include_usage is true)
      if (chunk.usage) {
        yield {
          type: 'usage',
          inputTokens: chunk.usage.prompt_tokens,
          outputTokens: chunk.usage.completion_tokens,
        };
      }

      const rawDelta = chunk.choices[0]?.delta;
      if (!rawDelta) continue;
      // Some providers (DeepSeek et al.) emit chain-of-thought as reasoning_content,
      // which is not in the OpenAI type. Read it without losing the known fields.
      const delta = rawDelta as typeof rawDelta & { reasoning_content?: string };

      if (delta.reasoning_content) {
        yield { type: 'thinking_delta', text: delta.reasoning_content };
      }

      if (delta.content) {
        yield { type: 'text_delta', text: delta.content };
      }

      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          const idx = tc.index;
          if (!toolCallsAccum.has(idx)) {
            toolCallsAccum.set(idx, { id: tc.id, name: tc.function?.name, args: '' });
            yield {
              type: 'tool_call_start',
              toolCallIndex: idx,
              toolCallId: tc.id,
              toolCallName: tc.function?.name,
            };
          }

          const accum = toolCallsAccum.get(idx)!;
          if (tc.function?.arguments) {
            accum.args += tc.function.arguments;
            yield { type: 'tool_call_delta', toolCallIndex: idx, toolCallArgs: tc.function.arguments };
          }
        }
      }

      if (chunk.choices[0]?.finish_reason === 'tool_calls') {
        for (const [idx, accum] of toolCallsAccum.entries()) {
          yield { type: 'tool_call_end', toolCallIndex: idx, toolCallId: accum.id, toolCallArgs: accum.args };
        }
      }
    }
  }
}
