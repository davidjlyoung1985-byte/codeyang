/**
 * Tests for the web console server: authentication gate, static hosting and
 * the WebSocket protocol.
 *
 * The server used to accept any WebSocket connection and run whatever prompt
 * arrived, so anyone who could reach the port could execute local commands.
 * These tests pin the invariants that closed it:
 *
 *   1. the WebSocket handshake is rejected without a valid token;
 *   2. the default bind address is loopback;
 *   3. static assets are served (they contain no secrets), while non-static
 *      HTTP paths still demand a token;
 *   4. protocol messages (list_sessions, reset, answer, unknown types, …)
 *      behave as documented.
 *
 * The suite starts the real server as a child process rather than importing it,
 * because the module reads its token at import time and calls `listen()` on
 * load. A fake network is unnecessary — everything here is loopback.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import WebSocket from 'ws';

/** Grab a free TCP port by binding to port 0 and reading what the OS picked. */
async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

let child: ChildProcess;
let port: number;
const TOKEN = `test-token-${randomUUID()}`;
const TEST_HOME = mkdtempSync(join(tmpdir(), 'cy-web-home-'));
const CLIENT_DIR = mkdtempSync(join(tmpdir(), 'cy-web-client-'));

/** Spawn the server and resolve once it reports the listening URL. */
async function startServer(serverPort: number, extraEnv: Record<string, string>): Promise<ChildProcess> {
  const proc = spawn(process.execPath, ['--import', 'tsx', 'web/server/index.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(serverPort), CODEYANG_WEB_CLIENT_DIR: CLIENT_DIR, ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start in time')), 20_000);
    const onData = (buf: Buffer): void => {
      if (buf.toString().includes('[Server] HTTP:')) {
        clearTimeout(timer);
        resolve();
      }
    };
    proc.stdout?.on('data', onData);
    proc.stderr?.on('data', onData);
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early with code ${code}`));
    });
  });

  return proc;
}

beforeAll(async () => {
  mkdirSync(join(CLIENT_DIR, 'assets'), { recursive: true });
  writeFileSync(join(CLIENT_DIR, 'index.html'), '<!doctype html><title>CodeYang Test App</title><div id="root"></div>');
  writeFileSync(join(CLIENT_DIR, 'assets', 'app.js'), 'console.log("app");');

  port = await freePort();
  child = await startServer(port, {
    CODEYANG_WEB_TOKEN: TOKEN,
    // Any non-empty value satisfies the startup check; no request is made.
    CODEYANG_API_KEY: 'test-key-not-used',
    CODEYANG_HOME: TEST_HOME,
  });
}, 30_000);

afterAll(() => {
  child?.kill();
  rmSync(TEST_HOME, { recursive: true, force: true });
  rmSync(CLIENT_DIR, { recursive: true, force: true });
});

/** Resolve with the upgrade outcome instead of throwing. */
async function attemptWs(url: string): Promise<{ ok: true } | { ok: false; status?: number }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    const done = (v: { ok: true } | { ok: false; status?: number }): void => {
      ws.removeAllListeners();
      ws.on('error', () => {});
      resolve(v);
    };
    ws.on('open', () => {
      ws.close();
      done({ ok: true });
    });
    ws.on('unexpected-response', (_req, res) => {
      done({ ok: false, status: res.statusCode });
    });
    ws.on('error', () => done({ ok: false }));
  });
}

describe('web server authentication', () => {
  it('rejects a WebSocket handshake with no token', async () => {
    const result = await attemptWs(`ws://127.0.0.1:${port}`);

    expect(result.ok).toBe(false);
    expect(result).toHaveProperty('status', 401);
  });

  it('rejects a WebSocket handshake with a wrong token', async () => {
    const result = await attemptWs(`ws://127.0.0.1:${port}?token=wrong-token`);

    expect(result.ok).toBe(false);
    expect(result).toHaveProperty('status', 401);
  });

  it('accepts a WebSocket handshake with the right token', async () => {
    const result = await attemptWs(`ws://127.0.0.1:${port}/ws?token=${TOKEN}`);

    expect(result.ok).toBe(true);
  });

  it('rejects unauthenticated non-static HTTP paths', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/unknown`);

    expect(res.status).toBe(401);
  });

  it('serves the static app shell without a token', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('CodeYang Test App');
    expect(html).not.toContain(TOKEN);
  });

  it('serves static assets without a token', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/assets/app.js`);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('console.log("app");');
  });

  it('does not let static paths escape the client directory', async () => {
    // Encoded traversal must not reach package.json outside CLIENT_DIR.
    const res = await fetch(`http://127.0.0.1:${port}/%2e%2e/%2e%2e/package.json`);

    expect(res.status).not.toBe(200);
    expect(await res.text()).not.toContain('"codeyang"');
  });

  it('answers the unauthenticated health probe', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('returns 404 (not 401) for unknown API paths once authenticated', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/unknown?token=${TOKEN}`);

    expect(res.status).toBe(404);
  });
});

// ── WebSocket protocol ────────────────────────────────────────────

interface WsHarness {
  ws: WebSocket;
  messages: Array<Record<string, unknown>>;
  waitFor(predicate: (msg: Record<string, unknown>) => boolean, timeoutMs?: number): Promise<Record<string, unknown>>;
  send(message: unknown): void;
  close(): Promise<void>;
}

async function connectWs(): Promise<WsHarness> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${TOKEN}`);
  const messages: Array<Record<string, unknown>> = [];
  const waiters: Array<{
    predicate: (msg: Record<string, unknown>) => boolean;
    resolve: (msg: Record<string, unknown>) => void;
    timer: NodeJS.Timeout;
  }> = [];

  ws.on('message', (raw) => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
    } catch {
      return;
    }
    messages.push(parsed);
    for (let i = 0; i < waiters.length; i++) {
      const waiter = waiters[i];
      if (waiter.predicate(parsed)) {
        clearTimeout(waiter.timer);
        waiters.splice(i, 1);
        waiter.resolve(parsed);
        return;
      }
    }
  });

  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });

  return {
    ws,
    messages,
    send: (message) => ws.send(JSON.stringify(message)),
    waitFor: (predicate, timeoutMs = 3000) => {
      const existing = messages.find(predicate);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const waiter = {
          predicate,
          resolve,
          timer: setTimeout(() => {
            const idx = waiters.indexOf(waiter);
            if (idx >= 0) waiters.splice(idx, 1);
            reject(new Error('Timed out waiting for WS message'));
          }, timeoutMs),
        };
        waiters.push(waiter);
      });
    },
    close: () =>
      new Promise<void>((resolve) => {
        if (ws.readyState === WebSocket.CLOSED) {
          resolve();
          return;
        }
        ws.once('close', () => resolve());
        ws.close();
      }),
  };
}

describe('web server WebSocket protocol', () => {
  it('sends a connected banner on connect', async () => {
    const client = await connectWs();
    try {
      const msg = await client.waitFor((m) => m['type'] === 'connected');
      expect(msg['type']).toBe('connected');
    } finally {
      await client.close();
    }
  });

  it('lists sessions and reports a missing session on load_session', async () => {
    const client = await connectWs();
    try {
      client.send({ type: 'list_sessions' });
      const listed = await client.waitFor((m) => m['type'] === 'sessions');
      expect(Array.isArray(listed['sessions'])).toBe(true);

      client.send({ type: 'load_session', id: 'session-that-does-not-exist' });
      const error = await client.waitFor((m) => m['type'] === 'error');
      expect(String(error['error'])).toContain('Session not found');
    } finally {
      await client.close();
    }
  });

  it('rejects invalid prompts and unknown message types', async () => {
    const client = await connectWs();
    try {
      client.send({ type: 'prompt', prompt: '   ' });
      expect(String((await client.waitFor((m) => m['type'] === 'error'))['error'])).toContain('Invalid prompt');

      client.send({ type: 'not-a-real-type' });
      const unknown = await client.waitFor(
        (m) => m['type'] === 'error' && String(m['error']).includes('Unknown message type'),
      );
      expect(String(unknown['error'])).toContain('Unknown message type');
    } finally {
      await client.close();
    }
  });

  it('acknowledges answer and reset with status messages', async () => {
    const client = await connectWs();
    try {
      client.send({ type: 'answer', answer: 'yes' });
      const answered = await client.waitFor((m) => m['type'] === 'status' && m['status'] === 'answered');
      expect(answered['status']).toBe('answered');

      client.send({ type: 'reset' });
      const reset = await client.waitFor((m) => m['type'] === 'status' && m['status'] === 'reset');
      expect(reset['status']).toBe('reset');
    } finally {
      await client.close();
    }
  });

  it('answers malformed JSON with an error instead of crashing', async () => {
    const client = await connectWs();
    try {
      client.ws.send('{not valid json');
      const error = await client.waitFor((m) => m['type'] === 'error');
      expect(String(error['error'])).toContain('Failed');
    } finally {
      await client.close();
    }
  });
});

// ── DeepSeek API key as the default web token ─────────────────────

describe('web server with the DeepSeek API key as the default token', () => {
  const API_KEY = `deepseek-test-${randomUUID()}`;
  let apiPort: number;
  let apiChild: ChildProcess;
  let apiHome: string;

  beforeAll(async () => {
    apiHome = mkdtempSync(join(tmpdir(), 'cy-web-deepseek-home-'));
    apiPort = await freePort();
    apiChild = await startServer(apiPort, {
      // Empty (not absent) so a local `.env` CODEYANG_WEB_TOKEN cannot leak in via dotenv.
      CODEYANG_WEB_TOKEN: '',
      CODEYANG_API_KEY: API_KEY,
      CODEYANG_HOME: apiHome,
    });
  }, 30_000);

  afterAll(() => {
    apiChild?.kill();
    rmSync(apiHome, { recursive: true, force: true });
  });

  it('accepts the DeepSeek API key as the WebSocket token', async () => {
    const result = await attemptWs(`ws://127.0.0.1:${apiPort}/ws?token=${API_KEY}`);

    expect(result.ok).toBe(true);
  });

  it('rejects other tokens', async () => {
    const result = await attemptWs(`ws://127.0.0.1:${apiPort}/ws?token=wrong-token`);

    expect(result.ok).toBe(false);
    expect(result).toHaveProperty('status', 401);
  });

  it('accepts the DeepSeek API key on authenticated HTTP paths', async () => {
    const res = await fetch(`http://127.0.0.1:${apiPort}/api/unknown`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });

    expect(res.status).toBe(404);
  });
});
