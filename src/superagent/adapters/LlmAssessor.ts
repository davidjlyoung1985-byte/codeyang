/**
 * The superagent `Assessor` port, answered by a codeyang LLM instead of a DeepSeek Harness Session.
 *
 * Upstream (`src/app/assessment.ts`, MasterAssessor) steers the candidate card into the main Session's turn and lets that
 * session judge it with `orchestrator_eval_decide`. codeyang has no long-lived main Session, so this adapter asks the
 * model directly with a strict JSON contract, then hands the answer to `Engine.decide` — the same call the main Session
 * makes, with the same `evalId` guard, so a decision can never land on a later Eval.
 *
 * `request` is async internally but the port is fire-and-forget by contract: the assessment runs after the Engine's
 * transaction committed, exactly as upstream's `assessment` effect does.
 */
import type { Assessor, Candidate, Policy } from '../core/ports.js';
import type { AssessmentOutcome } from '../core/ports.js';
import type { Engine } from '../core/engine.js';
import type { Trigger } from '../core/model.js';

/** What the LLM is asked to produce: one JSON object, no prose. */
export interface AssessmentAnswer {
  decision: 'accept' | 'ignore' | 'unavailable';
  title?: string;
  scope?: string;
  reason: string;
  acknowledgement?: string;
  /** Short ticket name, when the work needs one. */
  name?: string;
  /** Routing note for the worker. */
  note?: string;
  /** Ids of the admission rules the request matched. */
  rules?: string[];
  audit?: Record<string, unknown>;
}

/** Completes a prompt; injected so tests need no network and no API key. */
export type AssessorComplete = (input: { system: string; user: string }) => Promise<string>;

/** Only the Engine methods the assessor uses, as upstream gives it the `EngineForMainSession` role. */
export interface AssessorEngine {
  decide: Pick<Engine, 'decide'>['decide'];
  candidateDelivered: Pick<Engine, 'candidateDelivered'>['candidateDelivered'];
}

export interface LlmAssessorOptions {
  complete: AssessorComplete;
  /** Reads the Engine. A getter because the Engine and its Assessor reference each other (upstream does the same). */
  engine: () => AssessorEngine;
  /** Reads the current Policy, for the accept mode and the enabled rules the prompt lists. */
  policy: () => Policy;
  /** Ids and instructions of the rules a proactive candidate may match; empty when nobody wrote any. */
  rules?: () => { id: string; name: string; instruction: string }[];
  /** Reports a failed or refused assessment; the Eval is left to expire as upstream's does. */
  onError?: (error: unknown, candidate: Candidate) => void;
}

/** Max characters of a Trigger's text sent for assessment, as upstream's admission window limits it. */
const TRIGGER_TEXT_LIMIT = 4000;
const SUMMARY_LIMIT = 600;

const clip = (text: string, limit: number): string =>
  text.length <= limit ? text : `${text.slice(0, limit)}… (${text.length} chars)`;

const SYSTEM = [
  'You assess a message that may ask an engineering agent to change a repository.',
  'Answer with one JSON object and nothing else, shaped:',
  '{"decision":"accept"|"ignore"|"unavailable","title":string,"scope":string,"reason":string,',
  ' "acknowledgement":string?,"name":string?,"note":string?,"rules":string[],"audit":object?}',
  'Rules:',
  '- accept only when the message asks for implementation and the target is settled; give a short imperative title,',
  '  the scope of the change, and in "reason" why it may be accepted. "rules" lists the ids of the admission rules it matches.',
  '- ignore when the message asks for nothing, asks for something you cannot do, or the intent or target is unsettled;',
  '  say why in "reason".',
  '- unavailable when you could not judge it at all.',
  '- "acknowledgement" is an optional one-sentence reply to the person, at most 100 words, saying only that the work started.',
].join('\n');

/** The candidate as prompt text: bounded facts, never authority (see the port docs for `Candidate`). */
export function candidatePrompt(
  candidate: Candidate,
  rules: { id: string; name: string; instruction: string }[],
): string {
  const lines: string[] = [];
  lines.push(`Policy version: ${candidate.policyVersion}`);
  lines.push(`Request strength: ${candidate.strength}`);
  lines.push(`Thread: ${candidate.thread.key}`);
  if (rules.length) {
    lines.push('');
    lines.push('Admission rules you may match:');
    for (const rule of rules) lines.push(`- ${rule.id} (${rule.name}): ${rule.instruction}`);
  }
  lines.push('');
  lines.push('Messages in the batch:');
  for (const trigger of candidate.triggers) lines.push(triggerCard(trigger));
  const open = candidate.tickets.filter((ticket) => !ticket.ended);
  const related = open.length ? open : candidate.tickets;
  if (related.length) {
    lines.push('');
    lines.push(`Existing tickets on this thread (${candidate.tickets.length} total):`);
    for (const ticket of related.slice(0, 8)) {
      const state = ticket.ended ? `ended:${ticket.ended.outcome}` : 'open';
      lines.push(`- ${ticket.id} [${state}] ${ticket.title}`);
    }
  }
  return lines.join('\n');
}

function triggerCard(trigger: Trigger): string {
  const who = `${trigger.actor.source}:${trigger.actor.id}${trigger.human ? '' : ' (machine)'}`;
  const addressed = trigger.addressed ? ` [addressed: ${trigger.addressed}]` : '';
  const head = `- id=${trigger.id} from=${who}${addressed} at=${trigger.at}${trigger.url ? ` url=${trigger.url}` : ''}`;
  return `${head}\n  ${clip(trigger.text, TRIGGER_TEXT_LIMIT).replace(/\n/g, '\n  ')}`;
}

/** Parse the model's answer; throws when it is not the agreed JSON object. */
export function parseAssessmentAnswer(text: string): AssessmentAnswer {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  const body = fenced ? fenced[1]! : trimmed;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('assessment answer is not a JSON object');
  const parsed = JSON.parse(body.slice(start, end + 1)) as Partial<AssessmentAnswer>;
  if (typeof parsed !== 'object' || parsed === null) throw new Error('assessment answer is not an object');
  const decision = parsed.decision;
  if (decision !== 'accept' && decision !== 'ignore' && decision !== 'unavailable') {
    throw new Error(`assessment decision must be accept, ignore or unavailable; got ${String(decision)}`);
  }
  const reason = typeof parsed.reason === 'string' && parsed.reason.trim() ? parsed.reason.trim() : 'no reason given';
  return {
    decision,
    reason,
    ...(typeof parsed.title === 'string' && parsed.title.trim() ? { title: parsed.title.trim() } : {}),
    ...(typeof parsed.scope === 'string' && parsed.scope.trim() ? { scope: parsed.scope.trim() } : {}),
    ...(typeof parsed.acknowledgement === 'string' && parsed.acknowledgement.trim()
      ? { acknowledgement: parsed.acknowledgement.trim() }
      : {}),
    ...(typeof parsed.name === 'string' && parsed.name.trim() ? { name: parsed.name.trim() } : {}),
    ...(typeof parsed.note === 'string' && parsed.note.trim() ? { note: parsed.note.trim() } : {}),
    ...(Array.isArray(parsed.rules)
      ? { rules: parsed.rules.filter((id): id is string => typeof id === 'string') }
      : {}),
    ...(parsed.audit && typeof parsed.audit === 'object' ? { audit: parsed.audit as Record<string, unknown> } : {}),
  };
}

/**
 * Convert an answer into the Engine's outcome for an Eval of `strength`.
 *
 * A proactive (inferred) accept is only allowed on enabled matching rules while the Policy accepts inferred work; when it
 * is not, the answer is recorded as an `observed` ignore so the Decision shows what would have been accepted — the same
 * record upstream makes in `observe` mode.
 */
export function outcomeOf(
  answer: AssessmentAnswer,
  strength: Candidate['strength'],
  policy: Policy,
): AssessmentOutcome {
  const audit = answer.audit ? { audit: answer.audit } : {};
  if (answer.decision !== 'accept') return { kind: answer.decision, reason: answer.reason, ...audit };
  const rules = answer.rules ?? [];
  const title = answer.title;
  const scope = answer.scope;
  if (!title || !scope) {
    return { kind: 'ignore', reason: { code: 'directionUnsettled' }, ...audit };
  }
  if (!rules.length) return { kind: 'ignore', reason: { code: 'noRuleMatched' }, ...audit };
  if (strength === 'inferred' && !policy.admitsInferred(rules)) {
    return {
      kind: 'ignore',
      reason: { code: 'observed', values: { text: answer.reason } },
      audit: { ...audit.audit, would_accept: true, proposal: { title, scope } },
    };
  }
  return {
    kind: 'accept',
    title,
    scope,
    reason: answer.reason,
    rules,
    ...(answer.acknowledgement ? { acknowledgement: answer.acknowledgement.slice(0, SUMMARY_LIMIT) } : {}),
    ...(answer.name ? { name: answer.name } : {}),
    ...(answer.note ? { note: answer.note } : {}),
    ...audit,
  };
}

/**
 * The Assessor: one assessment per queued candidate, released when its Eval ends. Answers that arrive after the Eval
 * was replaced or expired are refused by the Engine's own `evalId` guard, so a late answer can never decide a later Eval.
 */
export class LlmAssessor implements Assessor {
  private readonly running = new Map<string, AbortController>();

  constructor(private readonly options: LlmAssessorOptions) {}

  request(candidate: Candidate): void {
    void this.assess(candidate);
  }

  release(evalId: string): void {
    const controller = this.running.get(evalId);
    if (controller) controller.abort();
    this.running.delete(evalId);
  }

  /** Whether an assessment for `evalId` is still in flight (for the panel and for tests). */
  isRunning(evalId: string): boolean {
    return this.running.has(evalId);
  }

  private async assess(candidate: Candidate): Promise<void> {
    const { complete, policy, rules, onError } = this.options;
    const engine = this.options.engine();
    const controller = new AbortController();
    this.running.set(candidate.evalId, controller);
    try {
      // The Eval's deadline counts from delivery, not from the request: an undelivered candidate never expires.
      engine.candidateDelivered(candidate.evalId);
      const user = candidatePrompt(candidate, rules?.() ?? []);
      const text = await complete({ system: SYSTEM, user });
      if (controller.signal.aborted) return;
      const answer = parseAssessmentAnswer(text);
      const outcome = outcomeOf(answer, candidate.strength, policy());
      const primary = candidate.triggers[0];
      if (!primary) return;
      engine.decide(primary.id, { ...outcome, evalId: candidate.evalId });
    } catch (error) {
      // A failed assessment decides nothing: the Eval stays open and expires as upstream's does, so the Trigger is
      // requeued rather than silently dropped.
      onError?.(error, candidate);
    } finally {
      if (this.running.get(candidate.evalId) === controller) this.running.delete(candidate.evalId);
    }
  }
}
