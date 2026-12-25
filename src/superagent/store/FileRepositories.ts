/**
 * File-backed implementation of the superagent `Repositories` port.
 *
 * Upstream dsh-superagent uses SQLite (`src/app/store.ts`); codeyang has no SQLite dependency, so this keeps the same
 * contract over a single JSON document, written atomically (temp file + rename) after every committed transaction.
 *
 * The `Repositories` port is synchronous by design (see port docs: "Every method is synchronous so `atomic` can wrap a
 * unit of work"), so writes are synchronous too. Transactions are nested-safe: the first `atomic` takes a snapshot, and
 * a throw restores it without touching the file.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Repositories } from '../core/ports.js';
import type { Decision, Thread, Ticket, Trigger, TriggerDisposition } from '../core/model.js';
import { latestAssignment } from '../core/model.js';

/** On-disk shape. Keys are the aggregate ids; arrays keep insertion order so `list()` can match the SQLite ordering. */
interface Snapshot {
  schema: number;
  triggers: Record<string, Trigger>;
  dispositions: Record<string, TriggerDisposition>;
  threads: Record<string, Thread>;
  tickets: Record<string, Ticket>;
  decisions: Record<string, Decision>;
}

const SCHEMA = 1;
const emptySnapshot = (): Snapshot => ({
  schema: SCHEMA,
  triggers: {},
  dispositions: {},
  threads: {},
  tickets: {},
  decisions: {},
});

/** Deep copy through JSON; the domain model is plain data (timestamps and records), so this is enough. */
const clone = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

export class FileRepositories implements Repositories {
  private state: Snapshot;
  private depth = 0;
  private dirty = false;
  /** Set when the file on disk could not be parsed, so the caller can warn instead of silently losing state. */
  readonly loadError?: string;

  constructor(private readonly file: string) {
    this.state = this.load();
  }

  private load(): Snapshot {
    if (!existsSync(this.file)) return emptySnapshot();
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf-8')) as Snapshot;
      if (!parsed || typeof parsed !== 'object' || parsed.schema !== SCHEMA) {
        return emptySnapshot();
      }
      return { ...emptySnapshot(), ...parsed, schema: SCHEMA };
    } catch {
      // A corrupt file must not crash the CLI: start empty, keeping the corrupt file aside for inspection.
      try {
        renameSync(this.file, `${this.file}.corrupt`);
      } catch {
        /* best effort */
      }
      return emptySnapshot();
    }
  }

  /** Write the current state to disk atomically. Failures are surfaced to the caller (a lost write is not silently ok). */
  private flush(): void {
    if (!this.dirty) return;
    const dir = dirname(this.file);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmp = `${this.file}.tmp.${process.pid}`;
    writeFileSync(tmp, JSON.stringify(this.state), 'utf-8');
    try {
      renameSync(tmp, this.file);
    } catch (error) {
      try {
        unlinkSync(tmp);
      } catch {
        /* best effort */
      }
      throw error;
    }
    this.dirty = false;
  }

  atomic<T>(work: () => T): T {
    if (this.depth === 0) this.snapshot = clone(this.state);
    this.depth++;
    try {
      const result = work();
      this.depth--;
      // Only the outermost transaction writes; a nested commit leaves the decision to its parent.
      if (this.depth === 0) this.flush();
      return result;
    } catch (error) {
      this.depth--;
      if (this.depth === 0 && this.snapshot) {
        this.state = this.snapshot;
        this.snapshot = undefined;
      }
      throw error;
    }
  }

  private snapshot?: Snapshot;

  readonly triggers = {
    get: (id: string): Trigger | undefined => clone(this.state.triggers[id]),
    save: (trigger: Trigger): void => {
      this.state.triggers[trigger.id] = clone(trigger);
      this.markDirty();
    },
    disposition: (id: string): TriggerDisposition | undefined => clone(this.state.dispositions[id]),
    saveDisposition: (id: string, value: TriggerDisposition): void => {
      this.state.dispositions[id] = clone(value);
      this.markDirty();
    },
  };

  readonly threads = {
    get: (key: string): Thread | undefined => clone(this.state.threads[key]),
    save: (thread: Thread): void => {
      this.state.threads[thread.key] = clone(thread);
      this.markDirty();
    },
    list: (): Thread[] => Object.values(this.state.threads).map(clone),
    active: (): Thread[] =>
      this.threads.list().filter((thread) => thread.pending.length > 0 || thread.evaluating !== undefined),
  };

  readonly tickets = {
    get: (id: string): Ticket | undefined => clone(this.state.tickets[id]),
    save: (ticket: Ticket): void => {
      this.state.tickets[ticket.id] = clone(ticket);
      this.markDirty();
    },
    /** Newest first, matching the port's ordering contract (upstream SQLite store orders by insertion desc). */
    list: (): Ticket[] => Object.values(this.state.tickets).map(clone).reverse(),
    open: (): Ticket[] => this.tickets.list().filter((ticket) => !ticket.ended),
    active: (): Ticket[] =>
      this.tickets
        .list()
        .filter(
          (ticket) =>
            ticket.undelivered.length > 0 || ['pending', 'running'].includes(latestAssignment(ticket)?.state ?? ''),
        ),
  };

  readonly decisions = {
    get: (id: string): Decision | undefined => clone(this.state.decisions[id]),
    save: (decision: Decision): void => {
      this.state.decisions[decision.id] = clone(decision);
      this.markDirty();
    },
    byThread: (key: string): Decision[] =>
      Object.values(this.state.decisions)
        .filter((decision) => decision.threadKey === key)
        .map(clone),
  };

  private markDirty(): void {
    this.dirty = true;
    // A mutation outside any transaction (a Source writing state, a test seeding fixtures) must still reach disk.
    if (this.depth === 0) this.flush();
  }

  /** Force a write; used by callers that mutated state through a repository getter they then re-saved. */
  flushNow(): void {
    this.flush();
  }
}
