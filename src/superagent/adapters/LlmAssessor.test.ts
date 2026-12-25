import { describe, expect, it, vi } from 'vitest';
import {
  LlmAssessor,
  candidatePrompt,
  outcomeOf,
  parseAssessmentAnswer,
  type AssessmentAnswer,
  type AssessorComplete,
} from './LlmAssessor.js';
import { key } from '../core/index.js';
import type { Candidate, Policy, Thread, Trigger } from '../core/index.js';

const trigger = (id: string, overrides: Partial<Trigger> = {}): Trigger => ({
  id,
  source: 'github',
  threads: [{ source: 'github', id: 'repo#1' }],
  actor: { source: 'github', id: 'alice' },
  human: true,
  addressed: 'mention',
  at: '2026-09-23T00:00:00Z',
  text: `please do ${id}`,
  meta: {},
  ...overrides,
});

const thread = (): Thread => ({
  key: 'github:repo#1',
  ref: { source: 'github', id: 'repo#1' },
  createdAt: '2026-09-23T00:00:00Z',
  subscriptions: [],
  correlated: [],
  pending: [],
  meta: {},
});

const candidate = (overrides: Partial<Candidate> = {}): Candidate => ({
  evalId: 'eval-1',
  thread: thread(),
  triggers: [trigger('t1')],
  strength: 'explicit',
  policyVersion: 'v1',
  tickets: [],
  ...overrides,
});

/** A Policy whose only interesting knob is whether inferred work may be accepted. */
function policy(overrides: Partial<Policy> = {}): Policy {
  return {
    version: 'v1',
    paused: false,
    evalTimeoutMs: 60_000,
    gate: () => ({ admissible: true, strength: 'explicit', basis: { via: 'addressed', addressed: 'mention' } }),
    revalidate: () => true,
    admitsInferred: (rules) => rules.length > 0,
    ...overrides,
  };
}

describe('parseAssessmentAnswer', () => {
  it('reads a plain JSON answer', () => {
    const answer = parseAssessmentAnswer('{"decision":"ignore","reason":"asks for nothing"}');
    expect(answer).toEqual({ decision: 'ignore', reason: 'asks for nothing' });
  });

  it('reads an answer inside a json code fence', () => {
    const answer = parseAssessmentAnswer(
      '```json\n{"decision":"accept","title":"Fix it","scope":"src/a.ts","reason":"asked"}\n```',
    );
    expect(answer.decision).toBe('accept');
    expect(answer.title).toBe('Fix it');
  });

  it('reads an answer with prose around the object', () => {
    const answer = parseAssessmentAnswer('Here you go: {"decision":"unavailable","reason":"no access"} — done.');
    expect(answer.decision).toBe('unavailable');
  });

  it('refuses a decision outside the three kinds', () => {
    expect(() => parseAssessmentAnswer('{"decision":"maybe","reason":"x"}')).toThrow(/accept, ignore or unavailable/);
  });

  it('refuses text that holds no JSON object', () => {
    expect(() => parseAssessmentAnswer('I think this is fine.')).toThrow(/not a JSON object/);
  });

  it('drops blank optional fields instead of keeping empty strings', () => {
    const answer = parseAssessmentAnswer('{"decision":"ignore","reason":"  ","title":"   ","rules":["r1",1,null]}');
    expect(answer.reason).toBe('no reason given');
    expect(answer.title).toBeUndefined();
    expect(answer.rules).toEqual(['r1']);
  });
});

describe('outcomeOf', () => {
  const accept = (overrides: Partial<AssessmentAnswer> = {}): AssessmentAnswer => ({
    decision: 'accept',
    title: 'Fix the parser',
    scope: 'src/parse.ts',
    reason: 'a person asked for it',
    rules: ['rule-1'],
    ...overrides,
  });

  it('accepts an explicit request with its rules and acknowledgement', () => {
    const outcome = outcomeOf(
      accept({ acknowledgement: 'On it.', name: 'fix-parser', note: 'start with the tokenizer' }),
      'explicit',
      policy(),
    );
    expect(outcome).toMatchObject({
      kind: 'accept',
      title: 'Fix the parser',
      scope: 'src/parse.ts',
      rules: ['rule-1'],
      acknowledgement: 'On it.',
      name: 'fix-parser',
      note: 'start with the tokenizer',
    });
  });

  it('ignores an accept with no rules matched', () => {
    expect(outcomeOf(accept({ rules: [] }), 'explicit', policy())).toMatchObject({
      kind: 'ignore',
      reason: { code: 'noRuleMatched' },
    });
  });

  it('ignores an accept that names no title or scope, as an unsettled direction', () => {
    expect(outcomeOf(accept({ title: undefined }), 'explicit', policy())).toMatchObject({
      kind: 'ignore',
      reason: { code: 'directionUnsettled' },
    });
    expect(outcomeOf(accept({ scope: undefined }), 'explicit', policy())).toMatchObject({
      kind: 'ignore',
    });
  });

  it('records what it would have accepted when inferred work is not admitted', () => {
    const outcome = outcomeOf(accept(), 'inferred', policy({ admitsInferred: () => false }));
    expect(outcome).toMatchObject({
      kind: 'ignore',
      reason: { code: 'observed', values: { text: 'a person asked for it' } },
    });
    expect(outcome.audit).toMatchObject({
      would_accept: true,
      proposal: { title: 'Fix the parser', scope: 'src/parse.ts' },
    });
  });

  it('accepts inferred work when the policy admits its rules', () => {
    expect(outcomeOf(accept(), 'inferred', policy({ admitsInferred: () => true }))).toMatchObject({ kind: 'accept' });
  });

  it('passes ignore and unavailable through with their audit data', () => {
    expect(outcomeOf({ decision: 'ignore', reason: 'not work', audit: { a: 1 } }, 'explicit', policy())).toEqual({
      kind: 'ignore',
      reason: 'not work',
      audit: { a: 1 },
    });
    expect(outcomeOf({ decision: 'unavailable', reason: 'no access' }, 'explicit', policy())).toMatchObject({
      kind: 'unavailable',
    });
  });
});

describe('candidatePrompt', () => {
  it('lists the rules, every trigger of the batch and the related tickets', () => {
    const prompt = candidatePrompt(
      candidate({
        triggers: [trigger('t1'), trigger('t2', { human: false, actor: { source: 'github', id: 'ci' } })],
        tickets: [],
      }),
      [{ id: 'rule-1', name: 'Small fixes', instruction: 'accept small, clearly asked-for fixes' }],
    );
    expect(prompt).toContain('rule-1 (Small fixes): accept small, clearly asked-for fixes');
    expect(prompt).toContain('id=t1 from=github:alice [addressed: mention]');
    expect(prompt).toContain('id=t2 from=github:ci (machine)');
    expect(prompt).toContain('Policy version: v1');
  });

  it('clips a very long message instead of sending all of it, and says how long it was', () => {
    const long = 'x'.repeat(5000);
    const prompt = candidatePrompt(candidate({ triggers: [trigger('t1', { text: long })] }), []);
    expect(prompt).toContain('(5000 chars)');
    expect(prompt.length).toBeLessThan(long.length);
  });
});

/** A minimal Engine stand-in that records the facts the assessor reports. */
function fakeEngine() {
  const delivered: string[] = [];
  const decided: Array<{ triggerId: string; outcome: unknown }> = [];
  return {
    delivered,
    decided,
    engine: {
      candidateDelivered: vi.fn((evalId: string) => delivered.push(evalId)),
      decide: vi.fn((triggerId: string, outcome: unknown) => {
        decided.push({ triggerId, outcome });
        return {} as never;
      }),
    },
  };
}

describe('LlmAssessor', () => {
  it('delivers the candidate, asks the model, and decides the trigger with the Eval id attached', async () => {
    const fake = fakeEngine();
    const complete: AssessorComplete = vi.fn(async () =>
      JSON.stringify({
        decision: 'accept',
        title: 'Fix the parser',
        scope: 'src/parse.ts',
        reason: 'asked',
        rules: ['rule-1'],
      }),
    );
    const assessor = new LlmAssessor({ complete, engine: () => fake.engine, policy: () => policy() });
    assessor.request(candidate());
    await vi.waitFor(() => expect(fake.decided.length).toBe(1));

    expect(fake.delivered).toEqual(['eval-1']);
    expect(fake.decided[0]!.triggerId).toBe('t1');
    expect(fake.decided[0]!.outcome).toMatchObject({ kind: 'accept', evalId: 'eval-1' });
    expect(assessor.isRunning('eval-1')).toBe(false);
  });

  it('decides nothing and reports the error when the model answer is unusable', async () => {
    const fake = fakeEngine();
    const onError = vi.fn();
    const assessor = new LlmAssessor({
      complete: async () => 'I cannot answer that.',
      engine: () => fake.engine,
      policy: () => policy(),
      onError,
    });
    assessor.request(candidate());
    await vi.waitFor(() => expect(onError).toHaveBeenCalled());
    expect(fake.decided).toEqual([]);
  });

  it('drops an answer that arrives after the Eval was released', async () => {
    const fake = fakeEngine();
    let finish: (text: string) => void = () => undefined;
    const complete: AssessorComplete = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    const assessor = new LlmAssessor({ complete, engine: () => fake.engine, policy: () => policy() });
    assessor.request(candidate());
    await vi.waitFor(() => expect(assessor.isRunning('eval-1')).toBe(true));
    // The Eval ends (expired, or replaced by a later one) while the model is still thinking.
    assessor.release('eval-1');
    finish(JSON.stringify({ decision: 'ignore', reason: 'too late' }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(fake.decided).toEqual([]);
  });

  it('keeps the two concurrent candidates apart by their Eval ids', async () => {
    const fake = fakeEngine();
    const replies = new Map([
      ['first', '{"decision":"ignore","reason":"one"}'],
      ['second', '{"decision":"ignore","reason":"two"}'],
    ]);
    const complete: AssessorComplete = async ({ user }) =>
      replies.get(user.includes('please do a') ? 'first' : 'second')!;
    const assessor = new LlmAssessor({ complete, engine: () => fake.engine, policy: () => policy() });
    assessor.request(candidate({ evalId: 'eval-a', triggers: [trigger('a')] }));
    assessor.request(candidate({ evalId: 'eval-b', triggers: [trigger('b')] }));
    await vi.waitFor(() => expect(fake.decided.length).toBe(2));
    expect(fake.decided.map((item) => [item.triggerId, (item.outcome as { evalId: string }).evalId])).toEqual([
      ['a', 'eval-a'],
      ['b', 'eval-b'],
    ]);
  });

  it('passes the enabled rules to the prompt', async () => {
    const fake = fakeEngine();
    const seen: string[] = [];
    const assessor = new LlmAssessor({
      complete: async ({ user }) => {
        seen.push(user);
        return '{"decision":"ignore","reason":"no"}';
      },
      engine: () => fake.engine,
      policy: () => policy(),
      rules: () => [{ id: 'rule-9', name: 'Refactors', instruction: 'accept behaviour-preserving cleanup' }],
    });
    assessor.request(candidate());
    await vi.waitFor(() => expect(seen.length).toBe(1));
    expect(seen[0]).toContain('rule-9 (Refactors)');
  });
});

describe('the assessor against a real Engine', () => {
  it('stores the Decision the model answered, on the Eval that held the Trigger', async () => {
    const { Engine, MemoryRepositories: Repo } = await import('../core/index.js');
    const repo = new Repo();
    const delivered: string[] = [];
    const assessor = new LlmAssessor({
      complete: async () => '{"decision":"ignore","reason":"asks for nothing"}',
      engine: () => engine,
      policy: () => policy(),
    });
    const engine = new Engine({
      repo,
      policy: () => policy(),
      scope: { scope: () => ({ listened: true, observed: false }) },
      assessor,
      executor: { start: () => undefined, deliver: () => undefined, stop: () => undefined },
      outbox: { send: () => undefined, status: () => undefined, withdraw: () => undefined },
      now: () => '2026-09-23T00:00:00Z',
    });
    engine.receive(trigger('t1'));
    engine.evaluateDue();
    await vi.waitFor(() => {
      const decision = repo.decisions.get(
        key('decision', key('eval', 'github:repo#1', 'v1', '2026-09-23T00:00:00Z', 't1')),
      );
      expect(decision?.kind).toBe('ignore');
    });
    expect(delivered).toEqual([]);
  });
});
