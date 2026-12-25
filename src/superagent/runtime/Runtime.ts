/**
 * The composition root: builds the superagent `Engine` with codeyang-side adapters, and runs its passes.
 *
 * Upstream's `src/app/runtime.ts` is the same shape — it contains no domain rules, only wiring, a lock, passes and
 * shutdown. codeyang's version swaps SQLite for JSON files, the DSH settings service for a settings object, the DSH
 * session for a codeyang `Agent`, and keeps the pass contract: one pass at a time, on a timer and on demand, which
 * expires overdue Evals and starts the Evals whose Triggers wait.
 */
import { Engine } from '../core/engine.js';
import type { EngineForMainSession, EngineForPeople, EngineForSources } from '../core/engine.js';
import type { DomainEvent, SourceScope } from '../core/ports.js';
import type { Trigger } from '../core/model.js';
import { FileRepositories } from '../store/FileRepositories.js';
import { FileOutbox, type MessageSender } from '../adapters/FileOutbox.js';
import { CodeyangExecutor, type TicketWorker } from '../adapters/CodeyangExecutor.js';
import { LlmAssessor, type AssessorComplete } from '../adapters/LlmAssessor.js';
import { defaultPolicySettings, policyOf, type PolicySettings } from '../policy/SettingsPolicy.js';
import { codeyangPath } from '../../utils/paths.js';

export interface RuntimeOptions {
  /** Directory for the superagent's own state; defaults to `<codeyang home>/superagent`. */
  stateDir?: string;
  /** Completes an assessment prompt; absent means no assessor, so proactive candidates are never assessed. */
  complete?: AssessorComplete;
  /** Runs a Ticket's turns; absent means nothing consumes launches. */
  worker?: TicketWorker;
  /** Delivers one queued outbox message to its Channel. */
  sender?: MessageSender;
  settings?: Partial<PolicySettings>;
  maxWorkers?: number;
  /** Which Sources this runtime listens to; defaults to every Source (the Source's own scope still applies). */
  scope?: SourceScope;
  /** Milliseconds between passes; upstream uses 2 s. */
  passIntervalMs?: number;
  onError?: (error: unknown, context: { phase: string; ticketId?: string }) => void;
  onEvent?: (event: DomainEvent) => void;
  now?: () => string;
}

const DEFAULT_PASS_INTERVAL_MS = 2000;

/**
 * Passes run one at a time: a pass asked for while one runs is queued and runs once after it, exactly as upstream's
 * `Passes` does, so two passes never race on the same Eval.
 */
export class Runtime {
  readonly repo: FileRepositories;
  readonly outbox: FileOutbox;
  readonly executor: CodeyangExecutor | undefined;
  readonly engine: Engine;
  private settings: PolicySettings;
  private readonly scope: SourceScope;
  private timer: NodeJS.Timeout | undefined;
  private passing = false;
  private passAgain = false;
  private stopped = false;
  private readonly listeners = new Set<(event: DomainEvent) => void>();
  private flushing = false;

  constructor(private readonly options: RuntimeOptions = {}) {
    const dir = options.stateDir ?? codeyangPath('superagent');
    this.repo = new FileRepositories(`${dir}/orchestrator.json`);
    this.outbox = new FileOutbox(
      `${dir}/outbox.json`,
      options.sender ??
        (async () => {
          throw new Error('no sender configured: start the runtime with a Channel sender to deliver outbox messages');
        }),
      options.now,
    );
    this.settings = { ...defaultPolicySettings(), ...options.settings };
    this.scope = options.scope ?? { scope: () => ({ listened: true, observed: false }) };
    const policy = () => policyOf(this.settings);

    // The Engine and its adapters reference each other, so both read the other through a getter: `this.engine` is only
    // assigned after they are constructed, and nothing reads it before the first pass.
    const engineOf = () => this.engine;

    this.executor = options.worker
      ? new CodeyangExecutor({
          repo: this.repo,
          engine: engineOf,
          worker: options.worker,
          ...(options.maxWorkers !== undefined ? { maxWorkers: options.maxWorkers } : {}),
          ...(options.onError
            ? {
                onError: (error, context) =>
                  options.onError!(error, {
                    phase: context.phase,
                    ...(context.ticketId ? { ticketId: context.ticketId } : {}),
                  }),
              }
            : {}),
        })
      : undefined;

    const assessor = options.complete
      ? new LlmAssessor({
          complete: options.complete,
          engine: engineOf,
          policy,
          rules: () => this.settings.rules.filter((rule) => rule.enabled),
          ...(options.onError
            ? { onError: (error, candidate) => options.onError!(error, { phase: `assessment:${candidate.evalId}` }) }
            : {}),
        })
      : noAssessor;

    this.engine = new Engine({
      repo: this.repo,
      policy,
      scope: this.scope,
      assessor,
      executor: this.executor ?? noExecutor,
      outbox: this.outbox,
      emit: (event) => this.emit(event),
      ...(options.now ? { now: options.now } : {}),
      prepareTicket: (ticket, outcome) => {
        const name = outcome.name ?? ticket.title;
        const assignment = outcome.note ?? '';
        // Nothing to record when the assessment supplied neither: the Ticket then carries no `execution`.
        return name === ticket.title && !assignment
          ? ticket
          : { ...ticket, execution: { name, directory: '', assignment } };
      },
    });
  }

  /** Subscribe to domain events (notices). Returns an unsubscribe function. */
  on(listener: (event: DomainEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: DomainEvent): void {
    try {
      this.options.onEvent?.(event);
    } catch (error) {
      this.options.onError?.(error, { phase: 'onEvent' });
    }
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        this.options.onError?.(error, { phase: `listener:${event.type}` });
      }
    }
  }

  /** The current Policy settings. Saving a new object changes the Policy's version, which requeues open Evals. */
  get currentSettings(): PolicySettings {
    return this.settings;
  }

  /** Replace the Policy settings; Evals in progress restart under the new version, as upstream's `policyChanged` does. */
  saveSettings(next: Partial<PolicySettings>): PolicySettings {
    const from = policyOf(this.settings).version;
    this.settings = { ...this.settings, ...next };
    const to = policyOf(this.settings).version;
    if (from !== to) this.engine.policyChanged(from, to, new Map());
    return this.settings;
  }

  // Role-scoped views of the Engine, as upstream hands each caller only its role's `Pick`.

  /** What a Source uses. */
  forSources(): EngineForSources {
    return this.engine;
  }
  /** What the main Session uses. */
  forMainSession(): EngineForMainSession {
    return this.engine;
  }
  /** What a person uses, through the CLI or the panel. */
  forPeople(): EngineForPeople {
    return this.engine;
  }

  /** A Source's request to take in a Trigger. */
  receive(trigger: Trigger): ReturnType<Engine['receive']> {
    const result = this.engine.receive(trigger);
    // A Trigger that queued work can start an Eval on the next pass rather than waiting for the timer.
    this.requestPass();
    return result;
  }

  /** Start the pass timer and flush any outbox messages left from a previous run. */
  start(): void {
    if (this.timer || this.stopped) return;
    this.executor?.resumeInterrupted();
    this.timer = setInterval(() => void this.pass(), this.options.passIntervalMs ?? DEFAULT_PASS_INTERVAL_MS);
    // Do not hold the process open for the timer alone: the CLI exits when the user is done.
    this.timer.unref?.();
    void this.pass();
  }

  /** Stop the timer, cancel workers and wait for them, then flush the outbox one last time. */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    await this.executor?.dispose();
    await this.outbox.flushPending().catch(() => 0);
  }

  /** Ask for a pass; runs once after a pass already in flight, so two passes never race. */
  requestPass(): void {
    if (this.stopped) return;
    if (this.passing) {
      this.passAgain = true;
      return;
    }
    void this.pass();
  }

  /** One pass: expire overdue Evals, start Evals whose Triggers wait, then flush the outbox. */
  async pass(): Promise<void> {
    if (this.passing || this.stopped) {
      if (this.passing) this.passAgain = true;
      return;
    }
    this.passing = true;
    try {
      this.engine.evaluateDue();
      await this.flushOutbox();
    } catch (error) {
      this.options.onError?.(error, { phase: 'pass' });
    } finally {
      this.passing = false;
    }
    if (this.passAgain) {
      this.passAgain = false;
      await this.pass();
    }
  }

  /** Send the outbox's pending messages, one pass at a time. */
  async flushOutbox(): Promise<number> {
    if (this.flushing) return 0;
    this.flushing = true;
    try {
      return await this.outbox.flushPending();
    } catch (error) {
      this.options.onError?.(error, { phase: 'outbox' });
      return 0;
    } finally {
      this.flushing = false;
    }
  }
}

/** Stands in when no worker is configured, so an Engine can still run (a Source that only records Triggers, tests). */
const noExecutor = {
  start: (): void => undefined,
  deliver: (): void => undefined,
  stop: (): void => undefined,
};

/** Stands in when no assessor is configured: proactive candidates then expire rather than being judged. */
const noAssessor = {
  request: (): void => undefined,
  release: (): void => undefined,
};
