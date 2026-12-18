/**
 * Shared types and interfaces for Agent core modules
 */
import type { AgentContextManager } from '../AgentContextManager.js';
import type { AgentToolExecutor } from '../AgentToolExecutor.js';
import type { StateManager } from '../managers/StateManager.js';
import type { ConversationManager } from '../managers/ConversationManager.js';
import type { VerificationPipeline } from '../../closed-loop/VerificationPipeline.js';
import type { FeedbackInjector } from '../../closed-loop/FeedbackInjector.js';
import type { WatcherSystem } from '../../closed-loop/WatcherSystem.js';
import type { ReflexionEngine } from '../../experimental/reflexion/ReflexionEngine.js';
import type { CritiqueEngine } from '../../experimental/reflexion/CritiqueEngine.js';
import type { Planner } from '../../planner/Planner.js';
import type { TreeOfThoughts } from '../../tot/TreeOfThoughts.js';
import type { A2AProtocol } from '../../a2a/A2AProtocol.js';
import type { Tracer } from '../../tracing/index.js';
import type { CircuitBreakerManager } from '../../circuit-breaker/index.js';
import type { Gateway } from '../../gateway/index.js';
import type { LLMClient } from '../LLMClient.js';

// NOTE: this module is types-only. It used to also export STREAM_TIMEOUT_MS and
// SIMILARITY_PREFIX_LEN, which nothing imported and which read process.env at
// module load (so the value was frozen before `.env` was loaded). The live
// copies are:
//   - STREAM_TIMEOUT_MS  -> agent/core/streaming.ts (envIntOr, spec default 300000)
//   - SIMILARITY_PREFIX_LEN -> agent/AgentUtils.ts

export type AssistantContentBlock =
  { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: unknown };

export type ToolResultBlock = {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error: boolean;
};

export interface AgentCallbacks {
  onUserMessage?: (text: string) => void;
  onAgentText?: (text: string) => void;
  onAgentDelta?: (text: string) => void;
  /** Reasoning-model chain-of-thought. Displayed separately from the answer. */
  onThinkingDelta?: (text: string) => void;
  onToolBatch?: (total: number) => void;
  onToolStart?: (name: string, args: Record<string, unknown>) => void;
  onToolResult?: (name: string, output: string, isError: boolean) => void;
  onQuestion?: (question: string, options?: Array<{ label: string; description: string }>) => void;
  onError?: (err: string) => void;
}

/**
 * Core execution state - minimal dependencies for the run loop
 */
export interface CoreState {
  client: LLMClient;
  cbs: AgentCallbacks;
  maxRetries: number;
  abortController: AbortController | null;
}

/**
 * State management and conversation tracking
 */
export interface ManagersState {
  ctxManager: AgentContextManager;
  toolExecutor: AgentToolExecutor;
  stateManager: StateManager;
  conversationManager: ConversationManager;
}

/**
 * Closed-loop verification and feedback systems
 */
export interface ClosedLoopState {
  verificationPipeline: VerificationPipeline | null;
  feedbackInjector: FeedbackInjector;
  watcher: WatcherSystem | null;
}

/**
 * Experimental features (reflexion, critique, planning, ToT, A2A)
 * These are optional and can be lazy-loaded
 */
export interface ExperimentalState {
  reflexionEngine: ReflexionEngine;
  critiqueEngine: CritiqueEngine;
  planner: Planner;
  treeOfThoughts: TreeOfThoughts;
  a2aProtocol: A2AProtocol;
  consolidationCounter: number;
}

/**
 * Infrastructure and observability
 */
export interface HarnessState {
  tracer: Tracer;
  currentTraceId: string;
  circuitBreakerManager: CircuitBreakerManager;
  gateway: Gateway;
}

/**
 * Agent internal state - shared across core modules
 *
 * This is a composition of focused state groups to enforce separation of concerns.
 * Each subsystem should only access the state group it needs:
 *
 * - run-loop.ts: Full AgentState (orchestrator)
 * - context.ts: CoreState + ManagersState + ExperimentalState (needs planner, ToT)
 * - tool-execution.ts: CoreState + ManagersState + ClosedLoopState + HarnessState
 * - streaming.ts: CoreState only
 * - verification.ts: CoreState + ManagersState + ClosedLoopState
 *
 * Future refactoring: Pass only required state groups to each function.
 * Current: All functions receive full AgentState for backward compatibility.
 */
export interface AgentState extends CoreState, ManagersState, ClosedLoopState, ExperimentalState, HarnessState {
  // All fields inherited from composed interfaces
}
