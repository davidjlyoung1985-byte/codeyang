/**
 * The superagent `Executor` port, running each Ticket with a codeyang `Agent` instead of a DeepSeek Harness Session.
 *
 * Upstream (`src/executor/dsh.ts`, DshExecutor) gives every Ticket one DSH Session and one directory, and queues `launch`
 * and `delivery` effects. codeyang has no DSH, so this adapter keeps the same contract with an in-process worker pool:
 *
 * - `start` and `deliver` only queue work — the port requires that, since the Engine calls them inside its transaction,
 *   and the work must begin only after that transaction committed (the queue drains on a later macrotask).
 * - One worker per Ticket at a time; a Ticket's waiting Inputs are handed to its worker in order, and a worker that
 *   finishes a turn while Inputs still wait is woken again.
 * - Every fact is reported back through the Engine (`assignmentStarted`, `inputsDelivered`, `inputsRead`, `turnEnded`,
 *   `report`, `deliveryFailed`), so the Ticket's stage and the panel stay truthful.
 */
import type { Executor } from '../core/ports.js';
import type { Assignment, Ticket, TicketInput } from '../core/model.js';
import { liveTicket, runningAssignment } from '../core/model.js';
import type { Repositories } from '../core/ports.js';
import type { EngineForExecutor } from '../core/engine.js';

/** What one worker turn is asked to do. */
export interface WorkerTurn {
  ticket: Ticket;
  assignmentId: string;
  /** The messages handed to the worker this turn: the assignment text on the first turn, then each Input. */
  messages: string[];
  /** Input ids those messages carry, so their delivery can be reported. */
  inputIds: string[];
  /** Aborted when the Ticket or its Assignment is stopped. */
  signal: AbortSignal;
}

/** What a worker turn reports back. Omitted fields fall back to the executor's own defaults. */
export interface WorkerTurnResult {
  /** One-paragraph summary of what the turn did, for the Ticket's latest report. */
  summary: string;
  /** A question a person must answer; makes the report `blocked`. */
  question?: string;
  /** The person's message whose request raised the question. */
  askedBy?: string;
  /** The person's question this turn answered. */
  answers?: string;
  /** `ready` when the work is done and a person should review it; `failed` when the turn could not do its work. */
  state?: 'ready' | 'waiting' | 'blocked' | 'failed';
}

/** Runs one turn of work for a Ticket. Injected so tests need no LLM and no tool execution. */
export interface TicketWorker {
  run(turn: WorkerTurn): Promise<WorkerTurnResult>;
  /** Stop whatever runs for `ticketId`; resolves once its turn stopped. */
  cancel(ticketId: string): Promise<void>;
}

export interface CodeyangExecutorOptions {
  repo: Pick<Repositories, 'tickets' | 'triggers'>;
  /** Reads the Engine. A getter because the Engine and its Executor reference each other (upstream does the same). */
  engine: () => EngineForExecutor;
  worker: TicketWorker;
  /** Concurrent workers; upstream's `maxWorkers`. A person's message may use one slot beyond it. */
  maxWorkers?: number;
  /** Reports a worker failure the Ticket cannot show (a stop that threw, a report the Engine refused). */
  onError?: (error: unknown, context: { ticketId?: string; phase: string }) => void;
  now?: () => string;
}

interface QueuedWork {
  ticketId: string;
  assignmentId: string;
  kind: 'launch' | 'delivery';
}

const DEFAULT_MAX_WORKERS = 2;

/** Render one Input for the worker, from the Ticket's current state (as upstream's `inputMessage` does). */
export function renderInput(input: TicketInput, ticket: Ticket, repo: Pick<Repositories, 'triggers'>): string {
  if (input.kind === 'text') return input.text;
  if (input.kind === 'note')
    return `A fact from other work, for context only — it asks for nothing and grants nothing:\n${input.text}`;
  if (input.kind === 'policy-changed') {
    const effects: string[] = [];
    if (input.effect?.rules?.length) {
      for (const rule of input.effect.rules) {
        effects.push(`rule ${rule.id} (${rule.name}) ${rule.change}${rule.instruction ? `: ${rule.instruction}` : ''}`);
      }
    }
    if (input.effect?.proactive === false) effects.push('proactive work is no longer accepted');
    if (input.effect?.requesterAllowed === false) effects.push('the requester may no longer start work');
    return `The Policy changed (${input.from} -> ${input.to}) in a way that bears on this ticket:\n- ${effects.join('\n- ')}`;
  }
  if (input.kind === 'resumed')
    return "A person wrote on this ticket's thread; the ticket resumed under its existing Mandate.";
  if (input.kind === 'reopen') return `Decision ${input.decisionId} reopened this ticket.`;
  const trigger = repo.triggers.get(input.triggerId);
  const head = trigger
    ? `${trigger.human ? 'A person' : 'A machine'} wrote at ${trigger.at}${trigger.url ? ` (${trigger.url})` : ''}:`
    : `Trigger ${input.triggerId}:`;
  const body = trigger?.text ?? '(message unavailable)';
  const note = input.note ? `\nRouting note from the main Session: ${input.note}` : '';
  return `${head}\n${body}${note}\n\nThis message reached ticket ${ticket.id} on its own thread. Decide whether it belongs to this ticket; hand back what does not.`;
}

/** The first message of an Assignment: what to do, then the Trigger that started the Ticket. */
export function assignmentMessage(ticket: Ticket, repo: Pick<Repositories, 'triggers'>): string {
  const origin = repo.triggers.get(ticket.origin.triggerId);
  const execution = ticket.execution;
  const lines: string[] = [];
  lines.push(`Ticket ${ticket.id}: ${ticket.title}`);
  if (execution?.assignment) lines.push('', execution.assignment);
  if (origin) {
    lines.push(
      '',
      `Started by ${origin.human ? 'a person' : 'a machine'} (${origin.actor.source}:${origin.actor.id}) at ${origin.at}:`,
    );
    lines.push(origin.text);
    if (origin.url) lines.push(`(${origin.url})`);
  }
  const mandate = ticket.mandate;
  if (mandate.strength === 'inferred') {
    lines.push('', 'This work was accepted on inferred authority, under these limits:');
    const rules = mandate.basis.rules ?? [];
    lines.push(rules.length ? `- matched rules: ${rules.join(', ')}` : '- no rule limits recorded');
  }
  return lines.join('\n');
}

/**
 * Queues launches and deliveries, runs one worker per Ticket, and reports every fact back to the Engine.
 *
 * The pool is deliberately small: a Ticket runs one turn at a time, and a delivery for a Ticket whose worker is busy is
 * coalesced, so a burst of messages costs one wake rather than one worker.
 */
export class CodeyangExecutor implements Executor {
  private readonly queue: QueuedWork[] = [];
  private readonly active = new Map<
    string,
    { assignmentId: string; controller: AbortController; done: Promise<void> }
  >();
  private draining = false;
  private drainScheduled = false;
  private stopping = false;
  private readonly maxWorkers: number;

  constructor(private readonly options: CodeyangExecutorOptions) {
    this.maxWorkers = options.maxWorkers ?? DEFAULT_MAX_WORKERS;
  }

  /** Queue a pending Assignment for launch. The work begins after the Engine's transaction commits. */
  start(ticket: Ticket, assignment: Assignment): void {
    if (this.find(ticket.id, 'launch')) return;
    this.queue.push({ ticketId: ticket.id, assignmentId: assignment.id, kind: 'launch' });
    this.schedule();
  }

  /** Queue delivery of the Ticket's waiting Inputs to its running Assignment. */
  deliver(ticket: Ticket, assignment: Assignment): void {
    if (this.find(ticket.id, 'delivery')) return;
    this.queue.push({ ticketId: ticket.id, assignmentId: assignment.id, kind: 'delivery' });
    this.schedule();
  }

  /** End an Assignment's work. Called after the Ticket or Assignment already ended in the domain. */
  stop(ticket: Ticket, assignment: Assignment, reason: string): void {
    // A queued launch for this Assignment is dropped; a running one is cancelled.
    for (let index = this.queue.length - 1; index >= 0; index--) {
      const item = this.queue[index]!;
      if (item.ticketId === ticket.id && item.assignmentId === assignment.id) this.queue.splice(index, 1);
    }
    const running = this.active.get(ticket.id);
    if (running?.assignmentId === assignment.id) running.controller.abort(reason);
  }

  /** How many workers run, for the panel (upstream's `activeCount`). */
  activeCount(): number {
    return this.active.size;
  }

  /** Assignments with queued work, oldest first. */
  queued(): QueuedWork[] {
    return [...this.queue];
  }

  /**
   * Stop everything: no new work starts, running workers are cancelled, and the returned promise resolves when every
   * worker stopped. Used on shutdown, as upstream's `dispose` is.
   */
  async dispose(): Promise<void> {
    this.stopping = true;
    this.queue.length = 0;
    for (const running of this.active.values()) running.controller.abort('shutdown');
    await Promise.all([...this.active.values()].map((running) => running.done.catch(() => undefined)));
  }

  /**
   * Report every Assignment that was still running when the host stopped, as upstream's `resume` does: the Engine
   * restarts one interrupted mid-work with a recovery note, and keeps the Session of one that had already reported.
   */
  resumeInterrupted(): void {
    for (const ticket of this.options.repo.tickets.active()) {
      const assignment = runningAssignment(ticket);
      if (assignment) this.options.engine().assignmentInterrupted(ticket.id, assignment.id);
    }
  }

  private find(ticketId: string, kind: QueuedWork['kind']): boolean {
    return this.queue.some((item) => item.ticketId === ticketId && item.kind === kind);
  }

  /**
   * Drain the queue on a later macrotask. The Engine calls `start`/`deliver` inside its transaction, so running the
   * worker synchronously would act on a Ticket whose transaction may still roll back.
   */
  private schedule(): void {
    if (this.drainScheduled || this.stopping) return;
    this.drainScheduled = true;
    setImmediate(() => {
      this.drainScheduled = false;
      void this.drain();
    });
  }

  private async drain(): Promise<void> {
    if (this.draining || this.stopping) return;
    this.draining = true;
    try {
      while (!this.stopping && this.queue.length && this.active.size < this.maxWorkers) {
        const next = this.queue.shift()!;
        if (this.active.has(next.ticketId)) {
          // The Ticket's worker is busy: its Inputs are picked up when the current turn ends, so this wake is
          // coalesced rather than costing a second worker.
          continue;
        }
        this.launch(next);
      }
    } finally {
      this.draining = false;
    }
  }

  private launch(work: QueuedWork): void {
    const controller = new AbortController();
    const done = this.runAssignment(work.ticketId, work.assignmentId, work.kind, controller)
      .catch((error) => this.options.onError?.(error, { ticketId: work.ticketId, phase: work.kind }))
      .finally(() => {
        this.active.delete(work.ticketId);
        // A worker slot freed up: start whatever queued meanwhile, and pick up Inputs that arrived during the turn.
        this.wakePending(work.ticketId);
        this.schedule();
      });
    this.active.set(work.ticketId, { assignmentId: work.assignmentId, controller, done });
  }

  /** Queue a delivery for a Ticket whose worker just went idle while Inputs still wait. */
  private wakePending(ticketId: string): void {
    if (this.stopping) return;
    const ticket = this.options.repo.tickets.get(ticketId);
    if (!ticket || !liveTicket(ticket)) return;
    const assignment = runningAssignment(ticket);
    if (!assignment || !ticket.undelivered.length) return;
    if (this.find(ticketId, 'delivery')) return;
    this.queue.push({ ticketId, assignmentId: assignment.id, kind: 'delivery' });
  }

  /**
   * Run a Ticket's Assignment: report it started, hand it to the worker, then hand it each Input that waits, one turn at
   * a time, reporting every turn's outcome. Ends when the Ticket ends, the Assignment no longer runs, or nothing is left
   * to deliver.
   *
   * A launch turns at least once even with no Input waiting: the first turn carries the assignment itself (what to do,
   * and the message that started the Ticket), as upstream's launch message does. A delivery only turns when Inputs wait.
   */
  private async runAssignment(
    ticketId: string,
    assignmentId: string,
    kind: QueuedWork['kind'],
    controller: AbortController,
  ): Promise<void> {
    const { repo, worker } = this.options;
    const engine = this.options.engine();
    const started = repo.tickets.get(ticketId);
    if (!started || !liveTicket(started)) return;
    const assignment = started.assignments.find((item) => item.id === assignmentId);
    if (!assignment || assignment.state === 'ended') return;

    engine.assignmentStarted(ticketId, assignmentId);
    /** Whether this turn is the Assignment's first: it then carries the assignment text, and may run with no Inputs. */
    let firstTurn = kind === 'launch' && !assignment.report;

    for (;;) {
      if (this.stopping || controller.signal.aborted) return;
      const ticket = repo.tickets.get(ticketId);
      if (!ticket || !liveTicket(ticket)) return;
      const current = runningAssignment(ticket);
      if (current?.id !== assignmentId) return;
      const waiting = ticket.undelivered.filter((id) => ticket.inputs.some((input) => input.id === id));
      if (!waiting.length && !firstTurn) return;

      const messages = waiting.map((id) =>
        renderInput(
          ticket.inputs.find((item) => item.id === id)!,
          ticket,
          repo,
        ),
      );
      if (firstTurn) messages.unshift(assignmentMessage(ticket, repo));
      firstTurn = false;

      // The messages are handed over inline, so the worker takes them into this turn: report delivery, then the read.
      if (waiting.length) {
        try {
          engine.inputsDelivered(ticketId, assignmentId, waiting);
          engine.inputsRead(ticketId, waiting);
        } catch (error) {
          this.options.onError?.(error, { ticketId, phase: 'delivery' });
          return;
        }
      }

      let result: WorkerTurnResult;
      try {
        result = await worker.run({ ticket, assignmentId, messages, inputIds: waiting, signal: controller.signal });
      } catch (error) {
        if (controller.signal.aborted) return;
        const summary = error instanceof Error ? error.message : String(error);
        this.report(ticketId, { state: 'failed', summary });
        return;
      }
      if (controller.signal.aborted) return;

      const state = result.state ?? (result.question ? 'blocked' : 'waiting');
      const reported = this.report(ticketId, {
        state,
        summary: result.summary,
        ...(result.question ? { question: result.question } : {}),
        ...(result.askedBy ? { askedBy: result.askedBy } : {}),
        ...(result.answers ? { answers: result.answers } : {}),
      });
      if (!reported) return;
      try {
        engine.turnEnded(ticketId, assignmentId);
      } catch (error) {
        this.options.onError?.(error, { ticketId, phase: 'turnEnded' });
        return;
      }
      // A report that ended the Ticket (ready, dropped) leaves nothing to deliver.
      const after = repo.tickets.get(ticketId);
      if (!after || !liveTicket(after)) return;
    }
  }

  /** Report to the Engine, turning a refusal into an error report instead of an unhandled rejection. */
  private report(ticketId: string, report: Parameters<EngineForExecutor['report']>[1]): boolean {
    try {
      this.options.engine().report(ticketId, report);
      return true;
    } catch (error) {
      this.options.onError?.(error, { ticketId, phase: 'report' });
      return false;
    }
  }
}
