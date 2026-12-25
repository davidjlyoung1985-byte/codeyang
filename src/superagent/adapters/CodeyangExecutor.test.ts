import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CodeyangExecutor,
  assignmentMessage,
  renderInput,
  type TicketWorker,
  type WorkerTurn,
} from './CodeyangExecutor.js';
import { FileRepositories } from '../store/FileRepositories.js';
import { Engine, ticketStage } from '../core/index.js';
import type { Executor, Policy, Ticket, TicketInput, Trigger } from '../core/index.js';

const ALICE = { source: 'chat', id: 'alice' };
const hour = (n: number) => `2026-09-23T0${n}:00:00Z`;

function trigger(id: string, overrides: Partial<Trigger> = {}): Trigger {
  return {
    id,
    source: 'chat',
    threads: [{ source: 'chat', id: 't1' }],
    actor: ALICE,
    human: true,
    at: hour(0),
    text: `message ${id}`,
    channel: { source: 'chat', thread: 't1', address: { message: id } },
    meta: {},
    ...overrides,
  };
}

/** A Policy that admits alice explicitly and ignores everyone else. */
const policy: Policy = {
  version: 'v1',
  paused: false,
  evalTimeoutMs: 60_000,
  gate: (t) =>
    t.human && t.actor.id === 'alice'
      ? { admissible: true, strength: 'explicit', basis: { via: 'addressed', addressed: 'mention' } }
      : { admissible: false, reason: 'not_a_member' },
  revalidate: () => true,
  admitsInferred: (rules) => rules.length > 0,
};

/** A harness that wires a real Engine to the real adapter under test, on a temp state directory. */
function harness(options: { worker?: TicketWorker; maxWorkers?: number; autostart?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'superagent-exec-'));
  const repo = new FileRepositories(join(dir, 'orchestrator.json'));
  let clock = 0;
  const now = () => new Date(Date.UTC(2026, 8, 23, 0, 0, clock++)).toISOString();
  const outbox = { send: vi.fn(), status: () => undefined, withdraw: vi.fn() };
  const errors: Array<{ phase: string; error: unknown }> = [];
  const turns: WorkerTurn[] = [];
  const defaultWorker: TicketWorker = {
    run: async (turn) => {
      turns.push(turn);
      return { summary: 'did the work', state: 'waiting' };
    },
    cancel: async () => undefined,
  };
  const engine: Engine = new Engine({
    repo,
    policy: () => policy,
    scope: { scope: () => ({ listened: true, observed: false }) },
    assessor: { request: () => undefined, release: () => undefined },
    // The engine needs an executor before the adapter exists; the adapter reads the engine back through a getter.
    executor: { start: () => undefined, deliver: () => undefined, stop: () => undefined } satisfies Executor,
    outbox,
    now,
  });
  const executor = new CodeyangExecutor({
    repo,
    engine: () => engine,
    worker: options.worker ?? defaultWorker,
    ...(options.maxWorkers !== undefined ? { maxWorkers: options.maxWorkers } : {}),
    onError: (error, context) => errors.push({ phase: context.phase, error }),
  });
  // Swap the placeholder executor for the adapter: the Engine holds its options object, so this rebinds it.
  (engine as unknown as { options: { executor: Executor } }).options.executor = executor;

  /** One pass plus the wait for the adapter's queued work to run, as the Runtime's pass loop does. */
  async function pump() {
    engine.evaluateDue();
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  /** Receive a trigger and let it through Eval, accept it, and let the worker start. */
  async function accept(t: Trigger, title = 'Work') {
    engine.receive(t);
    await pump();
    // No assessor is wired, so the Trigger goes straight to a direct accept by the main session.
    engine.decide(t.id, { kind: 'accept', title, scope: 'src/', reason: 'asked' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const ticket = repo.tickets.list().find((item) => item.origin.triggerId === t.id)!;
    return ticket;
  }

  const cleanup = () => rmSync(dir, { recursive: true, force: true });
  return { dir, repo, engine, executor, outbox, errors, turns, pump, accept, cleanup, now };
}

describe('renderInput', () => {
  const ticket = (): Ticket => ({
    id: 'ticket-1',
    title: 'Work',
    decisionId: 'd',
    mandate: {
      strength: 'explicit',
      policyVersion: 'v1',
      basis: { via: 'addressed', addressed: 'mention' },
      actor: ALICE,
      scope: 'src/',
    },
    channels: [],
    assignments: [],
    inputs: [],
    undelivered: [],
    createdAt: hour(0),
    updatedAt: hour(0),
    origin: { triggerId: 'trig-1', triggerIds: ['trig-1'] },
  });
  const repo = (triggers: Trigger[]) => ({
    triggers: { get: (id: string) => triggers.find((item) => item.id === id) },
  });

  it('renders a person message with its author, time and link', () => {
    const text = renderInput(
      { id: 'i1', kind: 'trigger', triggerId: 'trig-1', at: hour(1) },
      ticket(),
      repo([trigger('trig-1', { url: 'https://example.test/1' })]),
    );
    expect(text).toContain('A person wrote at 2026-09-23T00:00:00Z (https://example.test/1)');
    expect(text).toContain('message trig-1');
    expect(text).toContain('decide whether it belongs to this ticket'.replace('decide', 'Decide'));
  });

  it('renders a machine message as one', () => {
    const text = renderInput(
      { id: 'i1', kind: 'trigger', triggerId: 'trig-1', at: hour(1) },
      ticket(),
      repo([trigger('trig-1', { human: false, actor: { source: 'github', id: 'ci' } })]),
    );
    expect(text).toContain('A machine wrote');
  });

  it('renders a note as context that grants nothing', () => {
    const text = renderInput(
      { id: 'i1', kind: 'note', text: 'the other ticket found a bug', at: hour(1) },
      ticket(),
      repo([]),
    );
    expect(text).toContain('grants nothing');
    expect(text).toContain('the other ticket found a bug');
  });

  it('renders a policy change with the rules it names and the limits it lifts', () => {
    const input: TicketInput = {
      id: 'i1',
      kind: 'policy-changed',
      from: 'v1',
      to: 'v2',
      at: hour(1),
      effect: { rules: [{ id: 'r1', name: 'Small fixes', change: 'disabled' }], proactive: false },
    };
    const text = renderInput(input, ticket(), repo([]));
    expect(text).toContain('r1 (Small fixes) disabled');
    expect(text).toContain('proactive work is no longer accepted');
  });

  it('renders a resumed marker', () => {
    expect(renderInput({ id: 'i1', kind: 'resumed', triggerId: 'trig-1', at: hour(1) }, ticket(), repo([]))).toContain(
      'resumed',
    );
  });

  it('says so when the trigger is gone', () => {
    const text = renderInput({ id: 'i1', kind: 'trigger', triggerId: 'missing', at: hour(1) }, ticket(), repo([]));
    expect(text).toContain('Trigger missing');
    expect(text).toContain('(message unavailable)');
  });

  it('includes the routing note an attach carried', () => {
    const text = renderInput(
      { id: 'i1', kind: 'trigger', triggerId: 'trig-1', at: hour(1), note: 'this is the same as ticket-9' },
      ticket(),
      repo([trigger('trig-1')]),
    );
    expect(text).toContain('Routing note from the main Session: this is the same as ticket-9');
  });
});

describe('assignmentMessage', () => {
  it('carries the title, the assignment text and the originating message', () => {
    const text = assignmentMessage(
      {
        id: 'ticket-1',
        title: 'Fix the parser',
        decisionId: 'd',
        mandate: {
          strength: 'explicit',
          policyVersion: 'v1',
          basis: { via: 'addressed', addressed: 'mention' },
          actor: ALICE,
          scope: 'src/',
        },
        channels: [],
        assignments: [],
        inputs: [],
        undelivered: [],
        createdAt: hour(0),
        updatedAt: hour(0),
        origin: { triggerId: 'trig-1', triggerIds: ['trig-1'] },
        execution: { name: 'fix-parser', directory: '', assignment: 'start with the tokenizer' },
      },
      { triggers: { get: () => trigger('trig-1') } },
    );
    expect(text).toContain('Ticket ticket-1: Fix the parser');
    expect(text).toContain('start with the tokenizer');
    expect(text).toContain('Started by a person (chat:alice)');
  });

  it('states the limits of inferred authority', () => {
    const text = assignmentMessage(
      {
        id: 'ticket-1',
        title: 'Work',
        decisionId: 'd',
        mandate: {
          strength: 'inferred',
          policyVersion: 'v1',
          basis: { via: 'admission', cell: 'listedUnaddressed', rules: ['r1', 'r2'] },
          actor: ALICE,
          scope: 'src/',
        },
        channels: [],
        assignments: [],
        inputs: [],
        undelivered: [],
        createdAt: hour(0),
        updatedAt: hour(0),
        origin: { triggerId: 'trig-1', triggerIds: ['trig-1'] },
      },
      { triggers: { get: () => trigger('trig-1') } },
    );
    expect(text).toContain('inferred authority');
    expect(text).toContain('matched rules: r1, r2');
  });
});

describe('CodeyangExecutor', () => {
  it('starts an assignment, delivers the assignment message, and reports the turn', async () => {
    const h = harness();
    try {
      const ticket = await h.accept(trigger('trig-1'));
      expect(h.turns.length).toBe(1);
      expect(h.turns[0]!.ticket.id).toBe(ticket.id);
      expect(h.turns[0]!.messages[0]).toContain(ticket.title);

      const after = h.repo.tickets.get(ticket.id)!;
      const assignment = after.assignments.at(-1)!;
      expect(assignment.state).toBe('running');
      expect(assignment.report).toMatchObject({ state: 'waiting', summary: 'did the work' });
      // A waiting report leaves the ticket idle between turns, not queued.
      expect(ticketStage(after)).toEqual({ stage: 'idle' });
      expect(h.errors).toEqual([]);
    } finally {
      h.cleanup();
    }
  });

  it('hands a follow-up message to the running worker as its own turn', async () => {
    const h = harness();
    try {
      const ticket = await h.accept(trigger('trig-1'));
      h.engine.receive(trigger('trig-2', { at: hour(2), text: 'also fix the lexer' }));
      await h.pump();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(h.turns.length).toBe(2);
      expect(h.turns[1]!.messages.join('\n')).toContain('also fix the lexer');
      // The follow-up reached the ticket as an Input and stayed on the ticket.
      const after = h.repo.tickets.get(ticket.id)!;
      expect(after.inputs.some((input) => input.kind === 'trigger' && input.triggerId === 'trig-2')).toBe(true);
    } finally {
      h.cleanup();
    }
  });

  it('reports ready as a completed ticket, so the stage is person/review', async () => {
    const done: TicketWorker = {
      run: async () => ({ summary: 'opened a PR', state: 'ready' }),
      cancel: async () => undefined,
    };
    const h = harness({ worker: done });
    try {
      const ticket = await h.accept(trigger('trig-1'));
      const after = h.repo.tickets.get(ticket.id)!;
      expect(after.ended).toMatchObject({ by: 'executor', outcome: 'completed' });
      expect(ticketStage(after)).toEqual({ stage: 'ended' });
    } finally {
      h.cleanup();
    }
  });

  it('records a question as attention and shows it as waiting on a person', async () => {
    const asking: TicketWorker = {
      run: async () => ({ summary: 'need a decision', question: 'which parser should I keep?' }),
      cancel: async () => undefined,
    };
    const h = harness({ worker: asking });
    try {
      const ticket = await h.accept(trigger('trig-1'));
      const after = h.repo.tickets.get(ticket.id)!;
      expect(after.attention).toMatchObject({ question: 'which parser should I keep?' });
      expect(ticketStage(after)).toEqual({ stage: 'person', action: 'answer' });
    } finally {
      h.cleanup();
    }
  });

  it('reports a worker that throws as a failed report, not as an unhandled rejection', async () => {
    const broken: TicketWorker = {
      run: async () => {
        throw new Error('model provider went away');
      },
      cancel: async () => undefined,
    };
    const h = harness({ worker: broken });
    try {
      const ticket = await h.accept(trigger('trig-1'));
      const after = h.repo.tickets.get(ticket.id)!;
      expect(after.assignments.at(-1)!.report).toMatchObject({ state: 'failed' });
      expect(after.assignments.at(-1)!.report!.summary).toContain('model provider went away');
      expect(ticketStage(after)).toEqual({ stage: 'person', action: 'failed' });
    } finally {
      h.cleanup();
    }
  });

  it('cancels the worker when a person stops the ticket', async () => {
    let cancelled = false;
    let release: (() => void) | undefined;
    const slow: TicketWorker = {
      run: async (turn) => {
        await new Promise<void>((resolve) => {
          release = resolve;
          turn.signal.addEventListener('abort', () => resolve());
        });
        return { summary: 'stopped early' };
      },
      cancel: async () => {
        cancelled = true;
      },
    };
    const h = harness({ worker: slow });
    try {
      const ticket = await h.accept(trigger('trig-1'));
      await vi.waitFor(() => expect(release).toBeDefined());
      h.engine.stopTicket(ticket.id, 'a person changed their mind');
      await new Promise((resolve) => setTimeout(resolve, 30));
      const after = h.repo.tickets.get(ticket.id)!;
      expect(after.ended).toMatchObject({ by: 'human', outcome: 'stopped' });
      expect(after.ended!.reason).toBe('a person changed their mind');
      // The turn was cancelled through the signal, so nothing more was reported on the ended ticket.
      expect(cancelled).toBe(false);
      expect(after.assignments.every((item) => item.state === 'ended')).toBe(true);
    } finally {
      h.cleanup();
    }
  });

  it('runs at most maxWorkers tickets at once and starts the rest as slots free', async () => {
    const running = { now: 0, peak: 0 };
    const gates: Array<() => void> = [];
    const worker: TicketWorker = {
      run: async () => {
        running.now++;
        running.peak = Math.max(running.peak, running.now);
        await new Promise<void>((resolve) => gates.push(resolve));
        running.now--;
        return { summary: 'done' };
      },
      cancel: async () => undefined,
    };
    const h = harness({ worker, maxWorkers: 1 });
    try {
      // Two threads, so each Trigger gets its own Eval and its own Ticket (one Eval's batch becomes one Ticket).
      h.engine.receive(trigger('trig-1', { threads: [{ source: 'chat', id: 't1' }] }));
      h.engine.receive(trigger('trig-2', { at: hour(1), threads: [{ source: 'chat', id: 't2' }] }));
      await h.pump();
      h.engine.decide('trig-1', { kind: 'accept', title: 'One', scope: 'src/', reason: 'asked' });
      h.engine.decide('trig-2', { kind: 'accept', title: 'Two', scope: 'src/', reason: 'asked' });
      await vi.waitFor(() => expect(gates.length).toBe(1));
      // One worker slot: the second Ticket's launch waits rather than running beside the first.
      expect(running.peak).toBe(1);
      expect(h.executor.queued().some((item) => item.kind === 'launch')).toBe(true);
      // Free the first worker: the second Ticket's launch then runs.
      gates.shift()!();
      await vi.waitFor(() => expect(gates.length).toBe(1));
      expect(running.peak).toBe(1);
      gates.shift()!();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(running.peak).toBe(1);
    } finally {
      h.cleanup();
    }
  });

  it('dispose stops queued launches and waits for the running worker', async () => {
    let finished = false;
    const worker: TicketWorker = {
      run: async (turn) => {
        await new Promise<void>((resolve) => turn.signal.addEventListener('abort', () => resolve()));
        finished = true;
        return { summary: 'aborted' };
      },
      cancel: async () => undefined,
    };
    const h = harness({ worker });
    try {
      h.engine.receive(trigger('trig-1'));
      await h.pump();
      h.engine.decide('trig-1', { kind: 'accept', title: 'One', scope: 'src/', reason: 'asked' });
      await vi.waitFor(() => expect(h.executor.activeCount()).toBe(1));
      await h.executor.dispose();
      expect(finished).toBe(true);
      expect(h.executor.activeCount()).toBe(0);
      expect(h.executor.queued()).toEqual([]);
    } finally {
      h.cleanup();
    }
  });

  it('restarts an assignment that was mid-work when the host stopped, with a recovery note', async () => {
    let release: (() => void) | undefined;
    const worker: TicketWorker = {
      run: async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return { summary: 'finished after all' };
      },
      cancel: async () => undefined,
    };
    const h = harness({ worker });
    try {
      const ticket = await h.accept(trigger('trig-1'));
      await vi.waitFor(() => expect(release).toBeDefined());
      // The process died mid-work: the stored ticket shows a running assignment that never reported.
      const stored = h.repo.tickets.get(ticket.id)!;
      expect(stored.assignments.at(-1)!.state).toBe('running');
      expect(stored.assignments.at(-1)!.report).toBeUndefined();

      h.executor.resumeInterrupted();
      const after = h.repo.tickets.get(ticket.id)!;
      // A new Assignment exists after the interrupted one, and the worker was told the host restarted.
      expect(after.assignments.length).toBeGreaterThan(1);
      expect(after.assignments.at(-1)!.state).toBe('pending');
      expect(after.inputs.some((input) => input.kind === 'text' && /restarted/i.test(input.text))).toBe(true);
      release!();
    } finally {
      h.cleanup();
    }
  });

  it('leaves an assignment alone when it had already reported and no message arrived since', async () => {
    const h = harness();
    try {
      const ticket = await h.accept(trigger('trig-1'));
      // The worker reported `waiting` and nothing arrived after it: its Session keeps its state, as upstream does.
      h.executor.resumeInterrupted();
      const after = h.repo.tickets.get(ticket.id)!;
      expect(after.assignments.length).toBe(1);
      expect(after.inputs.some((input) => input.kind === 'text' && /restarted/i.test(input.text))).toBe(false);
    } finally {
      h.cleanup();
    }
  });

  it('does not start a second worker for one ticket while its turn runs', async () => {
    let release: (() => void) | undefined;
    const worker: TicketWorker = {
      run: async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return { summary: 'one turn' };
      },
      cancel: async () => undefined,
    };
    const h = harness({ worker, maxWorkers: 4 });
    try {
      const ticket = await h.accept(trigger('trig-1'));
      await vi.waitFor(() => expect(release).toBeDefined());
      // Two more messages arrive while the turn is running: they queue as Inputs, not as extra workers.
      h.engine.receive(trigger('trig-2', { at: hour(1) }));
      h.engine.receive(trigger('trig-3', { at: hour(2) }));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(h.executor.activeCount()).toBe(1);
      release!();
      await new Promise((resolve) => setTimeout(resolve, 30));
      const after = h.repo.tickets.get(ticket.id)!;
      expect(after.inputs.filter((input) => input.kind === 'trigger').length).toBeGreaterThanOrEqual(2);
    } finally {
      h.cleanup();
    }
  });
});
