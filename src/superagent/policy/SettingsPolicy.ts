/**
 * The superagent Policy, driven by codeyang-side settings instead of DSH's settings service.
 *
 * Mirrors upstream `src/policy.ts` (`settingsPolicy`) minus the zod schemas and the DSH settings plumbing: the gate,
 * Mandate revalidation and inferred-acceptance checks keep upstream's rules, so admission behaviour matches
 * the docs/002 authorization model.
 */
import { key } from '../core/ids.js';
import type { GateResult, Policy } from '../core/ports.js';
import type { ActorRef, AdmissionCell, AcceptMode, Mandate, Thread, Ticket, Trigger } from '../core/model.js';

/** A sender allowed to originate work, in its Source's own identity vocabulary. */
export interface AllowedSender {
  source: string;
  id: string;
}

/** A rule a proactive candidate may be accepted under (see docs/002). */
export interface AdmissionRule {
  id: string;
  name: string;
  instruction: string;
  enabled: boolean;
}

/** The admission table's cells, by whether the sender is listed and whether it addresses the agent. */
export type AdmissionRow = Partial<Record<AdmissionCell, 'explicit' | 'inferred' | 'ignore'>>;

export const ADMISSION_DEFAULTS: Readonly<Record<AdmissionCell, 'explicit' | 'inferred' | 'ignore'>> = {
  listedUnaddressed: 'inferred',
  unlistedAddressed: 'ignore',
  unlistedUnaddressed: 'ignore',
};

export interface PolicySettings {
  paused: boolean;
  allowedSenders: AllowedSender[];
  /** Bots whose messages may become inferred candidates; a bot that is listed still never makes an explicit request. */
  bots: AllowedSender[];
  rules: AdmissionRule[];
  /** Per-Source admission table overrides, by source id. */
  admission?: Record<string, AdmissionRow>;
  eval: { mode: AcceptMode; timeoutSeconds: number };
}

const STRENGTH: Record<'explicit' | 'inferred' | 'ignore', number> = { explicit: 2, inferred: 1, ignore: 0 };

const same = (a: { source: string; id: string }, b: { source: string; id: string }): boolean =>
  a.source === b.source && a.id === b.id;

const senderName = (actor: AllowedSender): string => `${actor.source}:${actor.id}`;

const listed = (list: readonly AllowedSender[], actor: ActorRef): AllowedSender | undefined =>
  list.find((item) => same(item, actor));

const admissionCell = (allowed: boolean, addressed: boolean): AdmissionCell =>
  allowed ? 'listedUnaddressed' : addressed ? 'unlistedAddressed' : 'unlistedUnaddressed';

/**
 * A stable hash of everything a Mandate depends on: rules, accept mode and the sender lists. Upstream also hashes each
 * Source's Policy part; codeyang has one flat sender list, so that is included instead.
 */
export function policyVersionOf(settings: PolicySettings): string {
  return key(
    'policy',
    JSON.stringify(settings.rules.map((rule) => [rule.id, rule.name, rule.instruction, rule.enabled])),
    settings.eval.mode,
    JSON.stringify(settings.allowedSenders.map(senderName).sort()),
    JSON.stringify(settings.bots.map(senderName).sort()),
    JSON.stringify(settings.admission ?? {}),
  ).slice(0, 16);
}

/**
 * Build a fresh, stateless Policy from settings. Upstream keeps no state on the Policy either: every call reads the
 * settings it was built from, so a saved change applies on the next `policyOf(settings)` (see Runtime.reloadPolicy).
 *
 * @param settings current policy settings
 * @param scope optional per-source listening scope; a trigger a Source does not listen to never reaches the gate
 */
export function policyOf(settings: PolicySettings, scope?: (trigger: Trigger) => boolean): Policy {
  const version = policyVersionOf(settings);
  const mode = settings.eval.mode;
  const rulesOn = (rules: readonly string[] | undefined): boolean =>
    (rules ?? []).every((id) => settings.rules.some((rule) => rule.enabled && rule.id === id));
  const admissionOf = (source: string, cell: AdmissionCell): 'explicit' | 'inferred' | 'ignore' =>
    settings.admission?.[source]?.[cell] ?? ADMISSION_DEFAULTS[cell];

  return {
    version,
    paused: settings.paused,
    evalTimeoutMs: settings.eval.timeoutSeconds * 1000,

    gate(trigger: Trigger, thread: Thread, tickets: Ticket[]): GateResult {
      if (scope && !scope(trigger)) return { admissible: false, reason: 'not_listened' };
      if (!trigger.human) {
        // Machine events: a listed bot becomes an inferred candidate at most; a senderless system/CI event is inferred
        // when the admission table allows it. Neither can ever be an explicit request.
        const bot = trigger.actor.id ? listed(settings.bots, trigger.actor) : undefined;
        if (trigger.actor.id && !bot) return { admissible: false, reason: 'not_human' };
        if (mode === 'off') return { admissible: false, reason: 'admission_ignored' };
        const recorded = { source: trigger.source, scope: trigger.meta };
        if (bot) {
          return {
            admissible: true,
            strength: 'inferred',
            basis: {
              ...recorded,
              via: 'bot',
              sender: senderName(bot),
              ...(trigger.addressed ? { addressed: trigger.addressed } : {}),
              observation: { mode },
            },
          };
        }
        const cell: AdmissionCell = 'unlistedUnaddressed';
        if (admissionOf(trigger.source, cell) !== 'inferred') return { admissible: false, reason: 'admission_ignored' };
        return {
          admissible: true,
          strength: 'inferred',
          basis: { ...recorded, via: 'admission', cell, observation: { mode } },
        };
      }
      const allowed = listed(settings.allowedSenders, trigger.actor);
      const recorded = {
        source: trigger.source,
        scope: trigger.meta,
        ...(allowed ? { sender: senderName(allowed) } : {}),
      };
      // A listed sender who addresses the agent always makes an explicit request (no table cell).
      if (allowed && trigger.addressed) {
        return {
          admissible: true,
          strength: 'explicit',
          basis: { ...recorded, via: 'addressed', addressed: trigger.addressed },
        };
      }
      const cell = admissionCell(!!allowed, !!trigger.addressed);
      const admission = admissionOf(trigger.source, cell);
      const basis = {
        ...recorded,
        via: 'admission' as const,
        cell,
        ...(trigger.addressed ? { addressed: trigger.addressed } : {}),
      };
      if (admission === 'explicit') return { admissible: true, strength: 'explicit', basis };
      // A follow-up on a thread that already has tickets is that thread's work; a direct message to the agent is one
      // sender's thread, so an unlisted sender's direct message is never a follow-up.
      const participating = thread.subscriptions.length > 0 || tickets.length > 0;
      if (!(trigger.addressed === 'direct' && !allowed) && (allowed || mode !== 'off') && participating) {
        return {
          admissible: true,
          strength: allowed ? 'explicit' : 'inferred',
          basis: { ...recorded, via: 'followup' },
        };
      }
      if (admission === 'inferred' && mode !== 'off') {
        return { admissible: true, strength: 'inferred', basis: { ...basis, observation: { mode } } };
      }
      return {
        admissible: false,
        reason: !allowed ? 'not_a_member' : admission === 'ignore' ? 'admission_ignored' : 'no_mention',
      };
    },

    admitsInferred(rules: readonly string[]): boolean {
      return mode === 'auto' && rules.length > 0 && rulesOn(rules);
    },

    revalidate(mandate: Mandate): boolean {
      const { basis } = mandate;
      const source = basis.source;
      if (scope) {
        // Re-check that the Source still listens at the recorded scope: an entry's meta is the Source's own.
        const probe = {
          source: source ?? '',
          meta: basis.scope ?? {},
          threads: [],
          actor: mandate.actor,
        } as unknown as Trigger;
        if (source && basis.scope && !scope(probe)) return false;
      }
      if (basis.via === 'followup') {
        return mandate.strength === 'explicit' || (mode === 'auto' && rulesOn(basis.rules));
      }
      if (basis.via === 'bot' && !listed(settings.bots, mandate.actor)) return false;
      if (basis.via === 'admission') {
        const cell = basis.cell;
        const isListed = !!listed(settings.allowedSenders, mandate.actor);
        if (cell === 'unlistedAddressed' && isListed) return true;
        const now: AdmissionCell = cell === 'unlistedUnaddressed' && isListed ? 'listedUnaddressed' : cell;
        if (now === 'listedUnaddressed' && !isListed) return false;
        const admission = admissionOf(source ?? '', now);
        if (STRENGTH[admission] < STRENGTH[mandate.strength]) return false;
        if (mandate.strength === 'explicit') return true;
      } else if (basis.via !== 'bot' && !listed(settings.allowedSenders, mandate.actor)) {
        return false;
      }
      // Observed/inferred Mandates hold only while auto mode is on and every matched rule is still enabled.
      if ((basis.via === 'admission' || basis.via === 'listed' || basis.via === 'bot') && basis.observation) {
        return mode === 'auto' && rulesOn(basis.rules);
      }
      return true;
    },
  };
}

/** Defaults for a fresh install: nothing is allowed until a person lists a sender or a bot. */
export function defaultPolicySettings(): PolicySettings {
  return {
    paused: false,
    allowedSenders: [],
    bots: [],
    rules: [],
    eval: { mode: 'off', timeoutSeconds: 300 },
  };
}
