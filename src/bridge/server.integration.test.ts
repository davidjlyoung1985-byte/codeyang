/**
 * Bridge server —— 真实 HTTP 集成测试。
 *
 * 为什么要有这个文件：
 * `server.unit.test.ts` 和 `server.extended.test.ts` 一共 300 多行，
 * 但两个文件都没有 import `server.ts`。它们在测试文件里把逻辑重写了一遍，
 * 然后断言自己刚写的字面量数组——`expect(['low','medium'].includes('low')).toBe(true)`
 * 测的是 Array.prototype.includes，不是本项目的任何代码。
 * 结果是 server.ts 覆盖率 3.93%、分支 0%，而测试套件全绿。
 *
 * 真正的风险不在"任务优先级有几种"，而在 authToken：
 * 这个服务监听 HTTP/WS，除 /api/health 外所有接口都只靠一个
 * `Authorization: Bearer <token>` 头做门禁。这里把它当真测。
 *
 * 只监听 127.0.0.1 的随机端口，跑完立刻关掉。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startBridgeServer } from './server.js';

type BridgeHandle = Awaited<ReturnType<typeof startBridgeServer>>;

let bridge: BridgeHandle;
let base: string;

beforeAll(async () => {
  // port 0 => 让内核分配空闲端口，避免与开发者本机的 9876 冲突。
  bridge = await startBridgeServer({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${bridge.port}`;
}, 30_000);

afterAll(async () => {
  await bridge?.stop();
});

const auth = () => ({ Authorization: `Bearer ${bridge.token}` });

describe('Bridge server / 健康检查', () => {
  it('不需要 token —— 监控探针必须能在没有凭据时工作', async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.taskCount).toBeTypeOf('number');
    expect(body.messageCount).toBeTypeOf('number');
  });

  it('健康检查不泄露 token', async () => {
    const res = await fetch(`${base}/api/health`);
    const text = await res.text();
    expect(text).not.toContain(bridge.token);
  });
});

describe('Bridge server / 认证边界', () => {
  const protectedPaths: [string, string][] = [
    ['GET', '/api/tasks'],
    ['GET', '/api/messages'],
    ['GET', '/api/info'],
  ];

  it.each(protectedPaths)('%s %s 无 token 时返回 401', async (method, path) => {
    const res = await fetch(`${base}${path}`, { method });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toMatch(/Unauthorized/i);
  });

  it.each(protectedPaths)('%s %s 持错误 token 时返回 401', async (method, path) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: 'Bearer definitely-not-the-token' },
    });
    expect(res.status).toBe(401);
  });

  it('缺少 Bearer 前缀的 token 不算通过', async () => {
    // 裸 token 是最容易写错的形式，必须拒绝，否则门禁形同虚设。
    const res = await fetch(`${base}/api/tasks`, {
      headers: { Authorization: bridge.token },
    });
    expect(res.status).toBe(401);
  });

  it.each(protectedPaths)('%s %s 持正确 token 时放行', async (method, path) => {
    const res = await fetch(`${base}${path}`, { method, headers: auth() });
    expect(res.status).toBe(200);
  });
});

describe('Bridge server / 任务 API', () => {
  it('POST /api/tasks 创建任务后能在列表里查到', async () => {
    const created = await fetch(`${base}/api/tasks`, {
      method: 'POST',
      headers: { ...auth(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'codeyang',
        to: 'claude-code',
        title: '集成测试任务',
        description: '由 bridge.server.integration.test.ts 创建',
        priority: 'high',
      }),
    });
    expect(created.status).toBeLessThan(400);
    const task = await created.json();
    expect(task.title).toBe('集成测试任务');
    expect(task.id).toBeTruthy();

    const listed = await fetch(`${base}/api/tasks`, { headers: auth() });
    const tasks = await listed.json();
    expect(Array.isArray(tasks)).toBe(true);
    expect(tasks.some((t: { id: string }) => t.id === task.id)).toBe(true);
  });

  it('按 agent 过滤任务只返回发给该 agent 的', async () => {
    await fetch(`${base}/api/tasks`, {
      method: 'POST',
      headers: { ...auth(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'codeyang', to: 'claude-code', title: '给 claude 的' }),
    });

    const res = await fetch(`${base}/api/tasks?agent=claude-code`, { headers: auth() });
    const tasks = await res.json();
    expect(tasks.every((t: { to: string }) => t.to === 'claude-code')).toBe(true);
  });

  it('未知路径返回 404 而不是把内部结构吐出来', async () => {
    const res = await fetch(`${base}/api/nope`, { headers: auth() });
    expect(res.status).toBe(404);
  });
});

describe('Bridge server / CORS 与预检', () => {
  it('OPTIONS 预检无需 token 即返回 204', async () => {
    // 浏览器先发 OPTIONS，此时不可能带自定义头；若这里要求 token，
    // 所有跨域请求都会在预检阶段失败。
    const res = await fetch(`${base}/api/tasks`, { method: 'OPTIONS' });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-headers')).toContain('Authorization');
  });
});
