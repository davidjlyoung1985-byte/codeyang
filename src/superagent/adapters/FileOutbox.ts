/**
 * The superagent `Outbox` port over a JSON receipt log.
 *
 * Upstream (`src/app/outbox.ts`) is the only writer of outbox receipts and sends each message through its Source's
 * Channel with retries. codeyang has no Channel abstraction yet, so this keeps the same guarantees that matter for the
 * domain — one message per id (idempotent), a `pending`/`sent`/`dropped` receipt, and `withdraw` for a message that has
 * not gone out — and hands delivery to an injected sender callback.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { OutboundMessage, Outbox, ReplyStatus } from '../core/ports.js';

/** Receipt of a queued message: what the domain (and the panel) can read back. */
export interface Receipt {
  id: string;
  channel: OutboundMessage['channel'];
  kind: OutboundMessage['kind'];
  ticketId?: string;
  text: string;
  status: ReplyStatus;
  queuedAt: string;
  /** When it went out, or why it was dropped. */
  sentAt?: string;
  droppedAt?: string;
  droppedReason?: string;
  attempts: number;
  lastError?: string;
}

/** Delivers one message; throwing keeps the receipt `pending` so the next pass retries it. */
export type MessageSender = (message: OutboundMessage) => Promise<void>;

interface OutboxFile {
  schema: number;
  receipts: Record<string, Receipt>;
}

const SCHEMA = 1;

export class FileOutbox implements Outbox {
  private receipts: Record<string, Receipt>;

  constructor(
    private readonly file: string,
    private readonly send_: MessageSender,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    this.receipts = this.load();
  }

  private load(): Record<string, Receipt> {
    if (!existsSync(this.file)) return {};
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf-8')) as OutboxFile;
      return parsed?.schema === SCHEMA ? (parsed.receipts ?? {}) : {};
    } catch {
      return {};
    }
  }

  private flush(): void {
    const dir = dirname(this.file);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmp = `${this.file}.tmp.${process.pid}`;
    const payload: OutboxFile = { schema: SCHEMA, receipts: this.receipts };
    writeFileSync(tmp, JSON.stringify(payload), 'utf-8');
    renameSync(tmp, this.file);
  }

  /** Queue a message idempotently; an id queued before keeps its first message. */
  send(message: OutboundMessage): void {
    if (this.receipts[message.id]) return;
    this.receipts[message.id] = {
      id: message.id,
      channel: message.channel,
      kind: message.kind,
      ...(message.ticketId ? { ticketId: message.ticketId } : {}),
      text: message.text,
      status: 'pending',
      queuedAt: this.now(),
      attempts: 0,
    };
    this.flush();
  }

  status(id: string): ReplyStatus | undefined {
    return this.receipts[id]?.status;
  }

  withdraw(id: string): void {
    const receipt = this.receipts[id];
    if (!receipt || receipt.status !== 'pending') return;
    receipt.status = 'dropped';
    receipt.droppedAt = this.now();
    receipt.droppedReason = 'withdrawn';
    this.flush();
  }

  /** Every receipt, for the panel and for tests. */
  all(): Receipt[] {
    return Object.values(this.receipts).map((receipt) => ({ ...receipt }));
  }

  /** Messages still waiting to go out, oldest first. */
  pending(): Receipt[] {
    return this.all().filter((receipt) => receipt.status === 'pending');
  }

  /**
   * Try to send every pending message, oldest first. A message that fails keeps waiting (its error is recorded) and the
   * pass continues, so one dead conversation cannot starve the rest.
   * @returns how many went out.
   */
  async flushPending(): Promise<number> {
    let sent = 0;
    // Read the ids first: `pending()` hands out copies, so each receipt is re-read from the store to be updated.
    for (const { id } of this.pending()) {
      const receipt = this.receipts[id];
      if (!receipt || receipt.status !== 'pending') continue;
      const message: OutboundMessage = {
        id: receipt.id,
        channel: receipt.channel,
        text: receipt.text,
        kind: receipt.kind,
        ...(receipt.ticketId ? { ticketId: receipt.ticketId } : {}),
      };
      try {
        await this.send_(message);
        // The message may have been withdrawn while it was in flight: a withdrawal wins, so it is not marked sent.
        const current = this.receipts[id];
        if (!current || current.status !== 'pending') continue;
        current.status = 'sent';
        current.sentAt = this.now();
        current.attempts++;
        delete current.lastError;
        sent++;
      } catch (error) {
        const current = this.receipts[id];
        if (!current) continue;
        current.attempts++;
        current.lastError = (error instanceof Error ? error.message : String(error)).slice(0, 300);
      }
    }
    this.flush();
    return sent;
  }

  /** Drop a message whose conversation can no longer receive it, so it stops being retried. */
  drop(id: string, reason: string): void {
    const receipt = this.receipts[id];
    if (!receipt || receipt.status !== 'pending') return;
    receipt.status = 'dropped';
    receipt.droppedAt = this.now();
    receipt.droppedReason = reason;
    this.flush();
  }
}
