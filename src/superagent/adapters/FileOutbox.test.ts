import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileOutbox, type MessageSender } from './FileOutbox.js';
import type { OutboundMessage } from '../core/index.js';

const message = (id: string, overrides: Partial<OutboundMessage> = {}): OutboundMessage => ({
  id,
  channel: { source: 'github', thread: 'repo#1', address: { comment: '1' } },
  text: 'hello',
  kind: 'reply',
  ...overrides,
});

function harness(sender?: MessageSender) {
  const dir = mkdtempSync(join(tmpdir(), 'superagent-outbox-'));
  const file = join(dir, 'outbox.json');
  const sent: OutboundMessage[] = [];
  const defaultSender: MessageSender = async (msg) => {
    sent.push(msg);
  };
  const outbox = new FileOutbox(file, sender ?? defaultSender);
  return { dir, file, outbox, sent, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

describe('FileOutbox', () => {
  it('queues a message once and keeps its receipt', () => {
    const h = harness();
    try {
      h.outbox.send(message('m1'));
      expect(h.outbox.status('m1')).toBe('pending');
      expect(h.outbox.pending().map((item) => item.id)).toEqual(['m1']);
    } finally {
      h.cleanup();
    }
  });

  it('keeps the first message when an id is queued twice', () => {
    const h = harness();
    try {
      h.outbox.send(message('m1', { text: 'first' }));
      h.outbox.send(message('m1', { text: 'second' }));
      expect(h.outbox.all().length).toBe(1);
      expect(h.outbox.all()[0]!.text).toBe('first');
    } finally {
      h.cleanup();
    }
  });

  it('sends pending messages oldest first and marks them sent', async () => {
    const h = harness();
    try {
      h.outbox.send(message('m1', { text: 'one' }));
      h.outbox.send(message('m2', { text: 'two' }));
      expect(await h.outbox.flushPending()).toBe(2);
      expect(h.sent.map((item) => item.text)).toEqual(['one', 'two']);
      expect(h.outbox.status('m1')).toBe('sent');
      expect(h.outbox.pending()).toEqual([]);
      // A second flush sends nothing again.
      expect(await h.outbox.flushPending()).toBe(0);
    } finally {
      h.cleanup();
    }
  });

  it('keeps a failed message waiting, records why, and retries it on the next flush', async () => {
    let fail = true;
    const h = harness(async (msg) => {
      if (fail && msg.id === 'm1') throw new Error('conversation is gone');
      h.sent.push(msg);
    });
    try {
      h.outbox.send(message('m1'));
      h.outbox.send(message('m2'));
      expect(await h.outbox.flushPending()).toBe(1);
      // The failed one stays pending with its error, and did not block the one behind it.
      const receipt = h.outbox.all().find((item) => item.id === 'm1')!;
      expect(receipt.status).toBe('pending');
      expect(receipt.lastError).toContain('conversation is gone');
      expect(receipt.attempts).toBe(1);
      expect(h.outbox.status('m2')).toBe('sent');

      fail = false;
      expect(await h.outbox.flushPending()).toBe(1);
      expect(h.outbox.status('m1')).toBe('sent');
      expect(h.outbox.all().find((item) => item.id === 'm1')!.lastError).toBeUndefined();
    } finally {
      h.cleanup();
    }
  });

  it('withdraws a message that has not gone out, and leaves a sent one alone', async () => {
    const h = harness();
    try {
      h.outbox.send(message('m1'));
      h.outbox.withdraw('m1');
      expect(h.outbox.status('m1')).toBe('dropped');
      expect(h.outbox.all()[0]!.droppedReason).toBe('withdrawn');
      expect(await h.outbox.flushPending()).toBe(0);

      h.outbox.send(message('m2'));
      await h.outbox.flushPending();
      h.outbox.withdraw('m2');
      expect(h.outbox.status('m2')).toBe('sent');
    } finally {
      h.cleanup();
    }
  });

  it('drops a message whose conversation can no longer receive it, so it stops being retried', async () => {
    const h = harness(async () => {
      throw new Error('nope');
    });
    try {
      h.outbox.send(message('m1'));
      await h.outbox.flushPending();
      h.outbox.drop('m1', 'channelGone');
      expect(h.outbox.status('m1')).toBe('dropped');
      expect(await h.outbox.flushPending()).toBe(0);
    } finally {
      h.cleanup();
    }
  });

  it('ignores withdraw and drop for an unknown message', () => {
    const h = harness();
    try {
      h.outbox.withdraw('nope');
      h.outbox.drop('nope', 'why');
      expect(h.outbox.status('nope')).toBeUndefined();
    } finally {
      h.cleanup();
    }
  });

  it('reads its receipts back from disk, so a restart neither loses nor resends them', async () => {
    const h = harness();
    try {
      h.outbox.send(message('m1'));
      await h.outbox.flushPending();
      const reopened = new FileOutbox(h.file, async (msg) => {
        h.sent.push(msg);
      });
      expect(reopened.status('m1')).toBe('sent');
      expect(await reopened.flushPending()).toBe(0);
      expect(h.sent.length).toBe(1);
    } finally {
      h.cleanup();
    }
  });

  it('starts empty from a corrupt file instead of throwing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'superagent-outbox-'));
    const file = join(dir, 'outbox.json');
    writeFileSync(file, '{ not json', 'utf-8');
    try {
      const outbox = new FileOutbox(file, async () => undefined);
      expect(outbox.all()).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('counts attempts across flushes', async () => {
    let calls = 0;
    const h = harness(async () => {
      calls++;
      throw new Error('still failing');
    });
    try {
      h.outbox.send(message('m1'));
      await h.outbox.flushPending();
      await h.outbox.flushPending();
      expect(calls).toBe(2);
      expect(JSON.parse(readFileSync(h.file, 'utf-8')).receipts.m1.attempts).toBe(2);
    } finally {
      h.cleanup();
    }
  });

  it('hands the sender the full message it was queued with', async () => {
    const send = vi.fn(async () => undefined);
    const h = harness(send);
    try {
      h.outbox.send(message('m1', { kind: 'acknowledgement', ticketId: 'ticket-1', text: 'on it' }));
      await h.outbox.flushPending();
      expect(send).toHaveBeenCalledWith({
        id: 'm1',
        channel: { source: 'github', thread: 'repo#1', address: { comment: '1' } },
        text: 'on it',
        kind: 'acknowledgement',
        ticketId: 'ticket-1',
      });
    } finally {
      h.cleanup();
    }
  });
});
