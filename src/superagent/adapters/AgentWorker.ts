/**
 * A `TicketWorker` that runs a codeyang `Agent` turn per Ticket.
 *
 * Upstream gives each Ticket one DeepSeek Harness Session; here one `Agent` instance per Ticket plays that role, so the
 * Ticket's conversation survives across turns and a follow-up message lands in the same history. The Agent's tool set,
 * sandbox and permission model are codeyang's own — this adapter only builds the prompt and turns the callbacks back
 * into a report.
 */
import { Agent } from '../../agent/Agent.js';
import type { TicketWorker, WorkerTurn, WorkerTurnResult } from './CodeyangExecutor.js';

/** System instructions for a Ticket's worker. A ticket has authority only for the work its Mandate names. */
const WORKER_SYSTEM = [
  'You are working on one ticket of a proactive agent that watches a repository.',
  'Do the work the ticket asks for, inside the repository you were given.',
  'Report what you did in one short paragraph. When the work is finished and a person should review it, say so plainly.',
  'If you need a person to decide something, ask one specific question instead of guessing.',
  'Do not touch work outside this ticket, and do not report work you did not verify.',
].join('\n');

export interface AgentWorkerOptions {
  /** Builds the Agent for a Ticket; injected so tests can supply a fake or a configured instance. */
  createAgent: (ticketId: string) => Agent;
  /** Optional per-ticket working directory, set before the Agent runs. */
  enterDirectory?: (ticketId: string, directory: string) => Promise<void> | void;
  /** Directory each Ticket works in, from its `execution`; absent means the process's own directory. */
  directoryOf?: (ticketId: string) => string | undefined;
}

interface RunningAgent {
  agent: Agent;
  /** The question the Agent asked during its current turn, if any. */
  question?: string;
}

/**
 * Runs each Ticket's turns on one long-lived Agent and turns the run's callbacks into a `WorkerTurnResult`.
 *
 * `Agent.run` resolves when the loop ends, and reports its answer through `onAgentText`; a question raised through
 * `onQuestion` becomes the report's `question`, which the Engine records as the Ticket's `attention`.
 */
export class AgentWorker implements TicketWorker {
  private readonly agents = new Map<string, RunningAgent>();
  private readonly aborted = new Set<string>();

  constructor(private readonly options: AgentWorkerOptions) {}

  async run(turn: WorkerTurn): Promise<WorkerTurnResult> {
    const ticketId = turn.ticket.id;
    this.aborted.delete(ticketId);
    const running = this.agentFor(ticketId);
    const { agent } = running;
    running.question = undefined;

    const texts: string[] = [];
    const errors: string[] = [];
    agent.setCallbacks({
      onAgentText: (text) => {
        if (text.trim()) texts.push(text.trim());
      },
      onQuestion: (question) => {
        running.question ??= question;
      },
      onError: (error) => {
        errors.push(error);
      },
    });

    const directory = this.options.directoryOf?.(ticketId);
    if (directory) await this.options.enterDirectory?.(ticketId, directory);

    const prompt = [WORKER_SYSTEM, '', ...turn.messages].join('\n');
    await agent.run(prompt);

    if (turn.signal.aborted || this.aborted.has(ticketId)) {
      return { summary: 'The ticket was stopped before this turn finished.', state: 'waiting' };
    }
    const summary = texts.join('\n').trim();
    if (!summary && errors.length) {
      return { summary: errors.slice(0, 3).join('; ').slice(0, 600), state: 'failed' };
    }
    return {
      summary: (summary || 'The turn ended without a report.').slice(0, 2000),
      ...(running.question ? { question: running.question } : {}),
    };
  }

  async cancel(ticketId: string): Promise<void> {
    this.aborted.add(ticketId);
    const running = this.agents.get(ticketId);
    if (!running) return;
    // Stop the stream and whatever tool is running, as the CLI's own interrupt does (see src/index.ts).
    running.agent.cancelRunningTools();
    running.agent.stopThinking();
  }

  /** Drop a Ticket's Agent, releasing its conversation once the Ticket ended. */
  forget(ticketId: string): void {
    this.agents.delete(ticketId);
    this.aborted.delete(ticketId);
  }

  private agentFor(ticketId: string): RunningAgent {
    const existing = this.agents.get(ticketId);
    if (existing) return existing;
    const running: RunningAgent = { agent: this.options.createAgent(ticketId) };
    this.agents.set(ticketId, running);
    return running;
  }
}
