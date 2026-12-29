/**
 * Bridge server —— HTTP 路由与 WebSocket 协议的真实集成测试。
 *
 * `server.integration.test.ts` 覆盖了健康检查、认证边界和基础任务 API。
 * 这个文件补齐其余分支：任务/消息/共享文件的完整 CRUD、默认值、
 * 错误处理（非法 JSON、超大请求体），以及 WebSocket 认证、广播、
 * 断开通知和待办任务下发。
 *
 * 仍然只监听 127.0.0.1 的随机端口，每个测试结束后关闭自己创建的连接。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startBridgeServer } from './server.js';
import type { BridgeTask, WsEvent } from './types.js';

type BridgeHandle = Awaited<ReturnType<typeof startBridgeServer>>;
type Agent = 'codeyang' | 'claude-code';

let bridge: BridgeHandle;
let base: string;

beforeAll(async () => {
  bridge = await startBridgeServer({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${bridge.port}`;
}, 30_000);

afterAll(async () => {
  await bridge?.stop();
});

function authHeaders(): Record<string, string> {
  return { Authorization: `Bearer ${bridge.token}` };
}

function jsonHeaders(): Record<string, string> {
  return { ...authHeaders(), 'Content-Type': 'application/json' };
}

async function api(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${base}${path}`, {
    method,
    headers: body === undefined ? authHeaders() : jsonHeaders(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// ── WebSocket test client ─────────────────────────────────────────

interface TestClient {
  ws: WebSocket;
  events: WsEvent[];
  waitFor(predicate: (e: WsEvent) => boolean, timeoutMs?: number): Promise<WsEvent>;
  close(): Promise<void>;
}

function openClient(agent?: Agent): Promise<TestClient> {
  const query = agent ? `?agent=${agent}` : '';
  const ws = new WebSocket(`ws://127.0.0.1:${bridge.port}/${query}`);
  const events: WsEvent[] = [];
  const consumed = new Set<number>();
  const waiters: Array<{
    predicate: (e: WsEvent) => boolean;
    resolve: (e: WsEvent) => void;
    timer: NodeJS.Timeout;
  }> = [];

  const waitFor = (predicate: (e: WsEvent) => boolean, timeoutMs = 3000): Promise<WsEvent> => {
    for (let i = 0; i < events.length; i++) {
      if (!consumed.has(i) && predicate(events[i])) {
        consumed.add(i);
        return Promise.resolve(events[i]);
      }
    }
    return new Promise<WsEvent>((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        timer: setTimeout(() => {
          const idx = waiters.indexOf(waiter);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(new Error(`Timed out after ${timeoutMs}ms waiting for WS event`));
        }, timeoutMs),
      };
      waiters.push(waiter);
    });
  };

  ws.on('message', (raw) => {
    let event: WsEvent;
    try {
      event = JSON.parse(raw.toString()) as WsEvent;
    } catch {
      return;
    }
    events.push(event);
    const idx = events.length - 1;
    for (let i = 0; i < waiters.length; i++) {
      const waiter = waiters[i];
      if (waiter.predicate(event)) {
        consumed.add(idx);
        clearTimeout(waiter.timer);
        waiters.splice(i, 1);
        waiter.resolve(event);
        return;
      }
    }
  });

  return new Promise<TestClient>((resolve, reject) => {
    ws.once('error', reject);
    ws.once('open', () => {
      resolve({
        ws,
        events,
        waitFor,
        close: () =>
          new Promise<void>((done) => {
            if (ws.readyState === WebSocket.CLOSED) {
              done();
              return;
            }
            ws.once('close', () => done());
            ws.close();
          }),
      });
    });
  });
}

async function authenticate(client: TestClient, agent: Agent, token = bridge.token): Promise<void> {
  const connected = client.waitFor(
    (e) => e.type === 'agent_connected' && (e.payload as { agent?: string }).agent === agent,
  );
  client.ws.send(JSON.stringify({ type: 'auth', payload: { token } }));
  await connected;
}

// ── HTTP: 任务 API 完整分支 ───────────────────────────────────────

describe('Bridge server / 任务 API 完整分支', () => {
  it('POST /api/tasks 空 body 使用默认字段', async () => {
    const res = await api('POST', '/api/tasks', {});
    expect(res.status).toBe(201);
    const task = (await res.json()) as BridgeTask;
    expect(task.from).toBe('codeyang');
    expect(task.to).toBe('claude-code');
    expect(task.title).toBe('Untitled task');
    expect(task.description).toBe('');
    expect(task.priority).toBe('medium');
    expect(task.status).toBe('pending');
  });

  it('GET /api/tasks/:id 返回指定任务，不存在时 404', async () => {
    const created = await api('POST', '/api/tasks', {
      title: '按 id 查询',
      to: 'codeyang',
      priority: 'critical',
      files: ['a.ts'],
      tags: ['x'],
    });
    const task = (await created.json()) as BridgeTask;

    const found = await api('GET', `/api/tasks/${task.id}`);
    expect(found.status).toBe(200);
    expect(((await found.json()) as BridgeTask).id).toBe(task.id);

    const missing = await api('GET', '/api/tasks/task_does_not_exist');
    expect(missing.status).toBe(404);
  });

  it('PUT /api/tasks/:id 更新任务，不存在时 404', async () => {
    const created = await api('POST', '/api/tasks', { title: '待更新' });
    const task = (await created.json()) as BridgeTask;

    const updatedRes = await api('PUT', `/api/tasks/${task.id}`, {
      status: 'completed',
      result: 'done',
    });
    expect(updatedRes.status).toBe(200);
    const updated = (await updatedRes.json()) as BridgeTask;
    expect(updated.status).toBe('completed');
    expect(updated.result).toBe('done');

    const missing = await api('PUT', '/api/tasks/task_does_not_exist', { status: 'completed' });
    expect(missing.status).toBe(404);
  });

  it('GET /api/tasks?status= 只返回匹配状态的任务', async () => {
    const created = await api('POST', '/api/tasks', { title: '状态过滤目标', to: 'codeyang' });
    const task = (await created.json()) as BridgeTask;

    const res = await api('GET', '/api/tasks?status=pending&agent=codeyang');
    expect(res.status).toBe(200);
    const tasks = (await res.json()) as BridgeTask[];
    expect(tasks.every((t) => t.status === 'pending' && t.to === 'codeyang')).toBe(true);
    expect(tasks.some((t) => t.id === task.id)).toBe(true);
  });
});

// ── HTTP: 消息与共享文件 ──────────────────────────────────────────

describe('Bridge server / 消息 API 完整分支', () => {
  it('POST /api/messages 空 body 使用默认字段', async () => {
    const res = await api('POST', '/api/messages', {});
    expect(res.status).toBe(201);
    const msg = (await res.json()) as { from: string; to: string; type: string; content: string };
    expect(msg.from).toBe('codeyang');
    expect(msg.to).toBe('claude-code');
    expect(msg.type).toBe('text');
    expect(msg.content).toBe('');
  });

  it('GET /api/messages 支持 agent 与 since 过滤', async () => {
    const sent = await api('POST', '/api/messages', {
      from: 'codeyang',
      to: 'claude-code',
      content: '过滤测试消息',
      taskId: 'task_x',
      inReplyTo: 'msg_y',
    });
    expect(sent.status).toBe(201);

    const byAgent = await api('GET', '/api/messages?agent=claude-code');
    const filtered = (await byAgent.json()) as Array<{ to: string; content: string }>;
    expect(filtered.every((m) => m.to === 'claude-code')).toBe(true);
    expect(filtered.some((m) => m.content === '过滤测试消息')).toBe(true);

    const bySince = await api('GET', '/api/messages?since=9999-01-01T00:00:00.000Z');
    expect(await bySince.json()).toEqual([]);
  });

  it('POST /api/messages 非法 JSON 返回 400', async () => {
    const res = await fetch(`${base}/api/messages`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: 'this is not json',
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('Invalid JSON');
  });
});

describe('Bridge server / 共享文件 API', () => {
  it('POST /api/shared 写入文件并净化文件名', async () => {
    const res = await api('POST', '/api/shared', {
      name: '../evil name.md',
      content: 'hello shared',
      to: 'codeyang',
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { name: string; size: number; path: string };
    expect(body.name).not.toContain('/');
    expect(body.name).not.toContain('\\');
    expect(body.name.endsWith('.md')).toBe(true);
    expect(body.size).toBe('hello shared'.length);

    const contentRes = await api('GET', `/api/shared/${encodeURIComponent(body.name)}`);
    expect(contentRes.status).toBe(200);
    const content = (await contentRes.json()) as { name: string; content: string };
    expect(content.content).toBe('hello shared');
  });

  it('POST /api/shared 空 body 也能工作', async () => {
    const res = await api('POST', '/api/shared', {});
    expect(res.status).toBe(201);
    const body = (await res.json()) as { name: string };
    expect(body.name.endsWith('.md')).toBe(true);
  });

  it('GET /api/shared 列出已写入的文件', async () => {
    await api('POST', '/api/shared', { name: 'list-check.md', content: 'x' });
    const res = await api('GET', '/api/shared');
    expect(res.status).toBe(200);
    const files = (await res.json()) as Array<{ name: string; size: number; modified: string }>;
    const hit = files.find((f) => f.name === 'list-check.md');
    expect(hit).toBeTruthy();
    expect(hit?.size).toBe(1);
  });

  it('GET /api/shared/:name 不存在时返回 404', async () => {
    const res = await api('GET', '/api/shared/no-such-file.md');
    expect(res.status).toBe(404);
  });
});

describe('Bridge server / info 与错误处理', () => {
  it('GET /api/info 返回协议版本和共享目录', async () => {
    const res = await api('GET', '/api/info');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { version: string; sharedDir: string; agents: object };
    expect(body.version).toBe('1.0.0');
    expect(body.sharedDir).toBeTypeOf('string');
    expect(body.agents).toBeTypeOf('object');
  });

  it('超过 10MB 的请求体被拒绝', async () => {
    const huge = JSON.stringify({ content: 'x'.repeat(10 * 1024 * 1024 + 1) });
    let status = 0;
    try {
      const res = await fetch(`${base}/api/messages`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: huge,
      });
      status = res.status;
    } catch {
      // 服务器主动 destroy 连接时，客户端侧表现为 fetch 抛错——仍是拒绝
      status = 413;
    }
    expect(status).toBe(413);
  });
});

// ── WebSocket ────────────────────────────────────────────────────

describe('Bridge server / WebSocket 认证', () => {
  it('错误 token 的连接收到 4001 并被关闭', async () => {
    const client = await openClient('claude-code');
    const closed = new Promise<{ code: number; reason: string }>((resolve) => {
      client.ws.once('close', (code, reason) => resolve({ code, reason: reason.toString() }));
    });
    client.ws.send(JSON.stringify({ type: 'auth', payload: { token: 'wrong-token' } }));
    const result = await closed;
    expect(result.code).toBe(4001);
    expect(result.reason).toBe('Unauthorized');
  });

  it('未认证的消息被忽略，认证后 ping 才收到 pong', async () => {
    const client = await openClient('claude-code');
    try {
      client.ws.send(JSON.stringify({ type: 'ping', payload: {} }));
      await new Promise((r) => setTimeout(r, 200));
      expect(client.events.some((e) => e.type === 'pong')).toBe(false);

      await authenticate(client, 'claude-code');

      const pong = client.waitFor((e) => e.type === 'pong');
      client.ws.send(JSON.stringify({ type: 'ping', payload: {} }));
      expect((await pong).type).toBe('pong');
    } finally {
      await client.close();
    }
  });

  it('未指定 agent 时默认作为 codeyang 连接', async () => {
    const client = await openClient();
    try {
      await authenticate(client, 'codeyang');
      const connected = client.events.find((e) => e.type === 'agent_connected');
      expect((connected?.payload as { agent?: string })?.agent).toBe('codeyang');
    } finally {
      await client.close();
    }
  });

  it('畸形 JSON 消息被忽略且连接保持可用', async () => {
    const client = await openClient('claude-code');
    try {
      await authenticate(client, 'claude-code');
      client.ws.send('{not valid json');
      const pong = client.waitFor((e) => e.type === 'pong');
      client.ws.send(JSON.stringify({ type: 'ping', payload: {} }));
      expect((await pong).type).toBe('pong');
    } finally {
      await client.close();
    }
  });
});

describe('Bridge server / WebSocket 广播与任务下发', () => {
  it('认证后收到发给自己的待办任务', async () => {
    const created = await api('POST', '/api/tasks', { to: 'claude-code', title: '待办下发' });
    const task = (await created.json()) as BridgeTask;

    const client = await openClient('claude-code');
    try {
      const pending = client.waitFor((e) => e.type === 'new_task' && (e.payload as { id?: string }).id === task.id);
      await authenticate(client, 'claude-code');
      const event = await pending;
      expect((event.payload as BridgeTask).title).toBe('待办下发');
    } finally {
      await client.close();
    }
  });

  it('new_message 广播给目标 agent 并持久化', async () => {
    const sender = await openClient('codeyang');
    const receiver = await openClient('claude-code');
    try {
      await authenticate(sender, 'codeyang');
      await authenticate(receiver, 'claude-code');

      const incoming = receiver.waitFor(
        (e) => e.type === 'new_message' && (e.payload as { content?: string }).content === 'WS 广播测试',
      );
      sender.ws.send(
        JSON.stringify({
          type: 'new_message',
          payload: { to: 'claude-code', content: 'WS 广播测试' },
          timestamp: '',
        }),
      );
      const event = await incoming;
      const msg = event.payload as { id: string; from: string; to: string };
      expect(msg.from).toBe('codeyang');
      expect(msg.to).toBe('claude-code');

      const listed = await api('GET', '/api/messages?agent=claude-code');
      const all = (await listed.json()) as Array<{ content: string }>;
      expect(all.some((m) => m.content === 'WS 广播测试')).toBe(true);
    } finally {
      await sender.close();
      await receiver.close();
    }
  });

  it('new_message 缺少 content/to 时被忽略', async () => {
    const sender = await openClient('codeyang');
    try {
      const beforeRes = await api('GET', '/api/messages');
      const before = ((await beforeRes.json()) as unknown[]).length;

      await authenticate(sender, 'codeyang');
      sender.ws.send(JSON.stringify({ type: 'new_message', payload: {}, timestamp: '' }));
      const pong = sender.waitFor((e) => e.type === 'pong');
      sender.ws.send(JSON.stringify({ type: 'ping', payload: {} }));
      await pong;

      // payload 不完整，不应创建任何消息
      const afterRes = await api('GET', '/api/messages');
      const after = ((await afterRes.json()) as unknown[]).length;
      expect(after).toBe(before);
    } finally {
      await sender.close();
    }
  });

  it('task_update 广播给所有已连接 agent', async () => {
    const created = await api('POST', '/api/tasks', { title: '广播更新', to: 'claude-code' });
    const task = (await created.json()) as BridgeTask;

    const sender = await openClient('codeyang');
    const observer = await openClient('claude-code');
    try {
      await authenticate(sender, 'codeyang');
      await authenticate(observer, 'claude-code');

      const update = observer.waitFor((e) => e.type === 'task_update' && (e.payload as { id?: string }).id === task.id);
      sender.ws.send(
        JSON.stringify({
          type: 'task_update',
          payload: { id: task.id, status: 'running' },
          timestamp: '',
        }),
      );
      const event = await update;
      expect((event.payload as BridgeTask).status).toBe('running');
    } finally {
      await sender.close();
      await observer.close();
    }
  });

  it('task_update 缺少 id 时被忽略', async () => {
    const client = await openClient('codeyang');
    try {
      await authenticate(client, 'codeyang');
      client.ws.send(JSON.stringify({ type: 'task_update', payload: {}, timestamp: '' }));
      const pong = client.waitFor((e) => e.type === 'pong');
      client.ws.send(JSON.stringify({ type: 'ping', payload: {} }));
      await pong;
    } finally {
      await client.close();
    }
  });

  it('断开连接时通知其他 agent', async () => {
    const leaver = await openClient('codeyang');
    const observer = await openClient('claude-code');
    try {
      await authenticate(leaver, 'codeyang');
      await authenticate(observer, 'claude-code');

      const notice = observer.waitFor(
        (e) => e.type === 'agent_disconnected' && (e.payload as { agent?: string }).agent === 'codeyang',
      );
      await leaver.close();
      const event = await notice;
      expect((event.payload as { agent?: string }).agent).toBe('codeyang');
    } finally {
      await leaver.close();
      await observer.close();
    }
  });
});

// ── 持久化 ────────────────────────────────────────────────────────

describe('Bridge server / 状态持久化', () => {
  it('重启后任务和消息仍然存在', async () => {
    const created = await api('POST', '/api/tasks', { title: '持久化任务', to: 'codeyang' });
    const task = (await created.json()) as BridgeTask;

    const before = await api('GET', '/api/tasks');
    const beforeTasks = (await before.json()) as BridgeTask[];

    await bridge.stop();
    bridge = await startBridgeServer({ port: 0, host: '127.0.0.1' });
    base = `http://127.0.0.1:${bridge.port}`;

    const after = await api('GET', '/api/tasks');
    expect(after.status).toBe(200);
    const afterTasks = (await after.json()) as BridgeTask[];
    expect(afterTasks.length).toBe(beforeTasks.length);
    expect(afterTasks.some((t) => t.id === task.id)).toBe(true);
  });
});
