import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Runtime } from './Runtime.js';
import type { TicketWorker } from '../adapters/CodeyangExecutor.js';
import type { DomainEvent, OutboundMessage, Trigger } from '../core/index.js';

const ALICE = { source: 'chat', id: 'alice' };

const trigger = (id: string, overrides: Partial<Trigger> = {}): Trigger => ({
  id,
  source: 'chat',
  threads: [{ source: 'chat', id: 't1' }],
  actor: ALICE,
  human: true,
  addressed: 'mention',
  at: '2026-09-23T00:00:00Z',
  text: `message ${id}`,
  channel: { source: 'chat', thread: 't1', address: { message: id } },
  meta: {},
  ...overrides,
});

const WORKER: TicketWorker = {
  run: async () => ({ summary: 'did it', state: 'waiting' }),
  cancel: async () => undefined,
};

const SETTINGS = {
  allowedSenders: [ALICE],
  rules: [{ id: 'r1', name: 'Small fixes', instruction: 'accept small asked-for fixes', enabled: true }],
  eval: { mode: 'auto' as const, timeoutSeconds: 60 },
};

function runtime(options: ConstructorParameters<typeof Runtime>[0] = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'superagent-runtime-'));
  const events: DomainEvent[] = [];
  const errors: Array<{ phase: string; ticketId?: string }> = [];
  const rt = new Runtime({
    stateDir: dir,
    settings: SETTINGS,
    onEvent: (event) => events.push(event),
    onError: (_error, context) => errors.push(context),
    ...options,
  });
  return { rt, dir, events, errors, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** A model that always answers the same way, so an Eval is actually decided. */
const answering = (answer: Record<string, unknown>) => async () => JSON.stringify(answer);

describe('Runtime', () => {
  it('receives a trigger, starts an Eval on the pass, and reports the domain events', async () => {
    const h = runtime({ complete: answering({ decision: 'ignore', reason: 'asks for nothing' }) });
    try {
      expect(h.rt.receive(trigger('trig-1'))).toBe('stored');
      await h.rt.pass();
      await vi.waitFor(() => expect(h.events.map((event) => event.type)).toContain('decision.recorded'));
      expect(h.events.map((event) => event.type)).toEqual(
        expect.arrayContaining(['trigger.received', 'eval.started', 'decision.recorded']),
      );
    } finally {
      h.cleanup();
    }
  });

  it('keeps a duplicate trigger out and filters one its scope does not listen to', async () => {
    const h = runtime({
      scope: {
        scope: (t) => (t.meta.muted ? { listened: false, reason: 'muted' } : { listened: true, observed: false }),
      },
    });
    try {
      expect(h.rt.receive(trigger('trig-1'))).toBe('stored');
      expect(h.rt.receive(trigger('trig-1'))).toBe('duplicate');
      expect(h.rt.receive(trigger('trig-2', { meta: { muted: true } }))).toBe('filtered');
      await h.rt.pass();
      // The muted trigger is stored with a filtered disposition and never reaches an Eval.
      const starts = h.events.filter((event) => event.type === 'eval.started');
      expect(starts.length).toBe(1);
      expect(starts[0]!.data).toMatchObject({ triggerIds: ['trig-1'] });
      expect(h.rt.repo.triggers.disposition('trig-2')?.filtered).toEqual({ code: 'muted' });
    } finally {
      h.cleanup();
    }
  });

  it('records the acceptance a decision makes and runs the ticket through the worker', async () => {
    const turns: string[] = [];
    const worker: TicketWorker = {
      run: async (turn) => {
        turns.push(turn.ticket.title);
        return { summary: 'did it', state: 'waiting' };
      },
      cancel: async () => undefined,
    };
    const h = runtime({ worker });
    try {
      h.rt.receive(trigger('trig-1'));
      await h.rt.pass();
      h.rt
        .forMainSession()
        .decide('trig-1', { kind: 'accept', title: 'Fix the parser', scope: 'src/', reason: 'asked' });
      await new Promise((resolve) => setTimeout(resolve, 40));
      expect(turns).toEqual(['Fix the parser']);
      const ticket = h.rt.repo.tickets.list()[0]!;
      expect(ticket.title).toBe('Fix the parser');
      expect(ticket.assignments.at(-1)!.report).toMatchObject({ state: 'waiting', summary: 'did it' });
    } finally {
      h.cleanup();
    }
  });

  it('hands the outbox the acknowledgement an accept carries and sends it', async () => {
    const sent: OutboundMessage[] = [];
    const h = runtime({
      worker: WORKER,
      sender: async (message) => {
        sent.push(message);
      },
    });
    try {
      h.rt.receive(trigger('trig-1'));
      await h.rt.pass();
      h.rt
        .forMainSession()
        .decide('trig-1', { kind: 'accept', title: 'Work', scope: 'src/', reason: 'asked', acknowledgement: 'On it.' });
      await new Promise((resolve) => setTimeout(resolve, 30));
      await h.rt.pass();
      expect(sent.map((message) => message.kind)).toEqual(['acknowledgement']);
      expect(sent[0]!.text).toBe('On it.');
    } finally {
      h.cleanup();
    }
  });

  it('reports a sender failure as an error there and then, and keeps the message for the next pass', async () => {
    let fail = true;
    const sent: string[] = [];
    const h = runtime({
      worker: WORKER,
      sender: async (message) => {
        if (fail) throw new Error('channel is down');
        sent.push(message.id);
      },
    });
    try {
      h.rt.receive(trigger('trig-1'));
      await h.rt.pass();
      h.rt
        .forMainSession()
        .decide('trig-1', { kind: 'accept', title: 'Work', scope: 'src/', reason: 'asked', acknowledgement: 'On it.' });
      await new Promise((resolve) => setTimeout(resolve, 20));
      await h.rt.pass();
      expect(sent).toEqual([]);
      expect(h.rt.outbox.pending().length).toBe(1);
      expect(h.rt.outbox.pending()[0]!.lastError).toContain('channel is down');
      fail = false;
      await h.rt.pass();
      expect(sent.length).toBe(1);
      expect(h.rt.outbox.pending()).toEqual([]);
    } finally {
      h.cleanup();
    }
  });

  it('restarts Evals in progress when the Policy version changes, and leaves them alone when it does not', async () => {
    const h = runtime();
    try {
      h.rt.receive(trigger('trig-1'));
      await h.rt.pass();
      expect(h.events.map((event) => event.type)).toContain('eval.started');
      // Saving the same senders changes no version, so no Eval restarts.
      h.rt.saveSettings({ allowedSenders: h.rt.currentSettings.allowedSenders });
      expect(h.events.map((event) => event.type)).not.toContain('policy.changed');

      h.rt.saveSettings({ eval: { mode: 'observe', timeoutSeconds: 60 } });
      const changed = h.events.filter((event) => event.type === 'policy.changed');
      expect(changed.length).toBe(1);
      // The Eval in progress was ended as unavailable and its trigger queued again under the new version.
      const decisions = h.rt.repo.decisions.byThread('chat:t1');
      expect(decisions.at(-1)).toMatchObject({ kind: 'unavailable', reason: [{ code: 'policyChanged' }] });
      expect(h.rt.repo.threads.get('chat:t1')!.pending).toEqual(['trig-1']);
    } finally {
      h.cleanup();
    }
  });

  it('queues an expired Eval again, and records it unavailable only after it expires three times', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'superagent-expire-'));
    try {
      const rt = new Runtime({
        stateDir: dir,
        settings: { ...SETTINGS, eval: { mode: 'auto', timeoutSeconds: 0 } },
        // A model that never answers: the Eval is delivered (its deadline starts) and then simply runs out of time.
        complete: () => new Promise<string>(() => undefined),
      });
      // Receive through the Source view: unlike `Runtime.receive`, it does not ask for a pass of its own, so each
      // `pass()` below is the only pass running.
      rt.forSources().receive(trigger('trig-1'));
      await rt.pass();
      expect(rt.repo.threads.get('chat:t1')!.evaluating).toBeDefined();

      // One pass expires the Eval and starts the next one for the same Trigger, so the expiry count climbs and no
      // Decision is recorded yet: upstream requeues twice before giving up.
      await rt.pass();
      expect(rt.repo.threads.get('chat:t1')!.expired).toBe(1);
      expect(rt.repo.decisions.byThread('chat:t1')).toEqual([]);
      await rt.pass();
      expect(rt.repo.threads.get('chat:t1')!.expired).toBe(2);
      expect(rt.repo.decisions.byThread('chat:t1')).toEqual([]);

      // The third expiry is past the requeue limit: the Eval is recorded unavailable for a timeout.
      await rt.pass();
      expect(rt.repo.threads.get('chat:t1')!.evaluating).toBeUndefined();
      expect(rt.repo.decisions.byThread('chat:t1').at(-1)).toMatchObject({
        kind: 'unavailable',
        reason: [{ code: 'timeout' }],
      });
      await rt.stop();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('accepts through the assessor when one is configured', async () => {
    const asked: string[] = [];
    const h = runtime({
      complete: async ({ user }) => {
        asked.push(user);
        return JSON.stringify({ decision: 'accept', title: 'Fix it', scope: 'src/', reason: 'asked', rules: ['r1'] });
      },
    });
    try {
      h.rt.receive(trigger('trig-1'));
      await h.rt.pass();
      await vi.waitFor(() => expect(h.rt.repo.tickets.list().length).toBe(1));
      expect(asked.length).toBe(1);
      expect(asked[0]).toContain('r1 (Small fixes)');
      expect(h.rt.repo.tickets.list()[0]!.title).toBe('Fix it');
    } finally {
      h.cleanup();
    }
  });

  it('runs one pass at a time, so a pass asked for during a pass runs after it', async () => {
    const h = runtime();
    try {
      await Promise.all([h.rt.pass(), h.rt.pass()]);
      expect(h.errors.filter((error) => error.phase === 'pass')).toEqual([]);
    } finally {
      h.cleanup();
    }
  });

  it('starts its timer, keeps processing on it, and stops processing once stopped', async () => {
    const h = runtime({ worker: WORKER, passIntervalMs: 5 });
    try {
      h.rt.start();
      h.rt.receive(trigger('trig-1'));
      await vi.waitFor(() => expect(h.events.map((event) => event.type)).toContain('eval.started'));
      await h.rt.stop();
      // After stop, a Trigger is still stored (that is a Source's call, not a pass) but no pass ever starts its Eval.
      const startsAfterStop = h.events.filter((event) => event.type === 'eval.started').length;
      h.rt.receive(trigger('trig-2'));
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(h.events.filter((event) => event.type === 'eval.started').length).toBe(startsAfterStop);
      expect(h.rt.repo.threads.get('chat:t1')!.pending).toContain('trig-2');
    } finally {
      h.cleanup();
    }
  });

  it('persists its state, so a restart reads the same triggers and tickets', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'superagent-restart-'));
    try {
      const first = new Runtime({
        stateDir: dir,
        settings: { allowedSenders: [ALICE], rules: [], eval: { mode: 'off', timeoutSeconds: 60 } },
        worker: WORKER,
      });
      first.receive(trigger('trig-1'));
      await first.pass();
      first.forMainSession().decide('trig-1', { kind: 'accept', title: 'Work', scope: 'src/', reason: 'asked' });
      await new Promise((resolve) => setTimeout(resolve, 30));
      await first.stop();

      const second = new Runtime({
        stateDir: dir,
        settings: { allowedSenders: [ALICE], rules: [], eval: { mode: 'off', timeoutSeconds: 60 } },
      });
      expect(second.repo.tickets.list().map((ticket) => ticket.title)).toEqual(['Work']);
      expect(second.repo.triggers.get('trig-1')).toBeDefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exposes the three role views of the Engine', () => {
    const h = runtime();
    try {
      // The three roles are the same Engine object narrowed by `Pick` at the type level, as upstream does.
      expect(h.rt.forSources()).toBe(h.rt.engine);
      expect(h.rt.forMainSession()).toBe(h.rt.engine);
      expect(h.rt.forPeople()).toBe(h.rt.engine);
      expect(typeof h.rt.forPeople().stopTicket).toBe('function');
      expect(typeof h.rt.forMainSession().decide).toBe('function');
    } finally {
      h.cleanup();
    }
  });

  it('lets a listener subscribe and unsubscribe, and reports a listener that throws without breaking the pass', async () => {
    const h = runtime();
    try {
      const seen: string[] = [];
      const off = h.rt.on((event) => seen.push(event.type));
      const offBad = h.rt.on(() => {
        throw new Error('listener blew up');
      });
      h.rt.receive(trigger('trig-1'));
      await h.rt.pass();
      off();
      offBad();
      expect(seen).toContain('trigger.received');
      expect(h.errors.some((error) => error.phase.startsWith('listener:'))).toBe(true);
      // The pass itself still ran: the Eval started despite the throwing listener.
      expect(h.events.map((event) => event.type)).toContain('eval.started');
    } finally {
      h.cleanup();
    }
  });
});
