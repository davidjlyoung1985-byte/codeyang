/**
 * CY Web Server — WebSocket bridge to a local Agent, plus static host
 * for the built web console (`dist-web/client`).
 *
 * ── SECURITY MODEL ──
 * This process can execute arbitrary local commands through the agent's tools,
 * so it is treated as a privileged endpoint, not a dev convenience:
 *
 *   1. **Loopback by default.** `listen(PORT)` with no host binds 0.0.0.0, which
 *      put an unauthenticated remote-code-execution endpoint on the LAN. The
 *      default host is now 127.0.0.1; exposing it elsewhere is an explicit
 *      opt-in via `CY_WEB_HOST`.
 *   2. **Token required on the WebSocket handshake.** The socket is the only
 *      path that can run prompts; it demands a shared secret (constant-time
 *      compared). By default this is the configured LLM API key (the DeepSeek
 *      key from `~/.cy/config.json`); `CY_WEB_TOKEN` overrides it,
 *      and an ephemeral token is generated and printed once if neither exists.
 *   3. **Static assets are public.** The built SPA (`index.html`, JS/CSS under
 *      `/assets/`) contains no secrets and is served without a token so the
 *      browser can load it and ask for the token itself. Every other HTTP
 *      path still requires the token (or is a 404 / 401).
 *   4. **Bounded input and concurrency.** `maxPayload` caps a single frame, and
 *      the session table is capped so one peer cannot exhaust memory by opening
 *      connections in a loop.
 */
import 'dotenv/config';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer, type IncomingMessage } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Agent } from '../../src/agent/Agent.js';
import { config, loadLocalConfig, setSessionApiKey } from '../../src/agent/config.js';
import { listSessions, loadSession, saveSession } from '../../src/utils/sessionStore.js';
import { setConfirmer, type ConfirmationDecision } from '../../src/permission/confirmation.js';
import type { BridgeMessageLike } from './protocol.js';
import { aliasLegacyEnv } from '../../src/utils/env-compat.js';

// Must run before the first env read below (legacy CODEYANG_* aliases).
aliasLegacyEnv();

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;

/** Loopback unless explicitly overridden. See SECURITY MODEL note 1. */
const HOST = process.env['CY_WEB_HOST'] || '127.0.0.1';

/** Max size of a single WebSocket frame (1 MiB) — a prompt is never larger. */
const MAX_WS_PAYLOAD = 1 << 20;

/** Max concurrent agent sessions. Each one holds an Agent + its transcript. */
const MAX_SESSIONS = 8;

/**
 * Static files for the web console. `npm run web:build` writes them here;
 * `CY_WEB_CLIENT_DIR` overrides the location (used by tests).
 */
const SERVER_DIR = fileURLToPath(new URL('.', import.meta.url));
const CLIENT_DIR = resolve(process.env['CY_WEB_CLIENT_DIR'] || join(SERVER_DIR, '..', '..', 'dist-web', 'client'));

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

/**
 * Shared secret for the WebSocket handshake and `/api/*`. Resolved in `start()`
 * after `loadLocalConfig()` has read `~/.cy/config.json`:
 *
 *   1. `CY_WEB_TOKEN` when set (explicit override / tests);
 *   2. otherwise the configured LLM API key — the DeepSeek API key — so the
 *      browser asks for the DeepSeek API key instead of a separate web
 *      password (one secret to manage);
 *   3. otherwise an ephemeral token generated and printed once.
 */
let AUTH_TOKEN = '';

function resolveAuthToken(apiKey: string): string {
  const fromEnv = (process.env['CY_WEB_TOKEN'] || '').trim();
  if (fromEnv) return fromEnv;
  if (apiKey) return apiKey;

  const generated = randomBytes(32).toString('base64url');
  console.log('[Server] No CY_WEB_TOKEN or LLM API key — generated an ephemeral token for this run.');
  console.log(`[Server] Token: ${generated}`);
  console.log('[Server] Pass it as ?token=<token> or an "Authorization: Bearer <token>" header.');
  return generated;
}

/** Constant-time token comparison. Length mismatch returns false without leaking timing. */
function tokenMatches(candidate: string): boolean {
  const given = Buffer.from(candidate ?? '', 'utf8');
  const expected = Buffer.from(AUTH_TOKEN, 'utf8');
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

/** Pull the token from the Authorization header or the `token` query parameter. */
function extractToken(req: IncomingMessage): string {
  const header = req.headers['authorization'];
  if (typeof header === 'string') {
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (match?.[1]) return match[1].trim();
  }
  try {
    const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
    return url.searchParams.get('token') ?? '';
  } catch {
    return '';
  }
}

/** Serve a file from the built client directory; refuses to escape CLIENT_DIR. */
function readStaticAsset(pathname: string): { data: Buffer; type: string } | null {
  const rel = pathname === '/' || pathname === '/index.html' ? 'index.html' : pathname.replace(/^\/+/, '');
  const abs = resolve(CLIENT_DIR, rel);
  if (abs !== CLIENT_DIR && !abs.startsWith(CLIENT_DIR + sep)) return null;
  if (!existsSync(abs)) return null;
  try {
    if (!statSync(abs).isFile()) return null;
    return { data: readFileSync(abs), type: MIME_TYPES[extname(abs).toLowerCase()] ?? 'application/octet-stream' };
  } catch {
    return null;
  }
}

/** Shown when the SPA has not been built yet (`npm run web:build`). */
function fallbackHtml(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head><meta charset="utf-8"><title>CY Web</title></head>
  <body style="font-family: system-ui, sans-serif; max-width: 640px; margin: 3rem auto; line-height: 1.7">
    <h1>CY Web Server</h1>
    <p>WebSocket server running on ${HOST}:${PORT}.</p>
    <p>前端尚未构建。运行 <code>npm run web:build</code> 后刷新，或使用 <code>npm run web:dev</code> 启动开发模式。</p>
    <p>连接地址：<code>ws://${HOST}:${PORT}/ws?token=&lt;token&gt;</code></p>
  </body>
</html>`;
}

const httpServer = createServer((req, res) => {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', `http://${HOST}:${PORT}`).pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request\n');
    return;
  }

  if (req.method === 'GET' && pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  // Static SPA assets are public — they contain no secrets (SECURITY MODEL note 3).
  if (req.method === 'GET' && !pathname.startsWith('/api/')) {
    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const asset = readStaticAsset(pathname);
    if (asset) {
      res.writeHead(200, {
        'Content-Type': asset.type,
        'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      res.end(asset.data);
      return;
    }
    // SPA fallback: extension-less paths render the app shell.
    if (extname(pathname) === '') {
      const index = readStaticAsset('/');
      if (index) {
        res.writeHead(200, { 'Content-Type': index.type, 'Cache-Control': 'no-cache' });
        res.end(index.data);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fallbackHtml());
      return;
    }
  }

  if (!tokenMatches(extractToken(req))) {
    res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('401 Unauthorized — a valid token is required (?token=… or Authorization: Bearer …).\n');
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found\n');
});

const wss = new WebSocketServer({
  server: httpServer,
  maxPayload: MAX_WS_PAYLOAD,
  // Reject the handshake before a socket or an Agent is ever allocated.
  verifyClient: (info, done) => {
    if (tokenMatches(extractToken(info.req))) {
      done(true);
      return;
    }
    done(false, 401, 'Unauthorized');
  },
});

// ── Permission confirmation bridge ────────────────────────────────
//
// `requestConfirmation()` in src/permission is a process-wide hook. We map its
// prompt onto the WebSocket of the session whose prompt is currently running,
// tracked with AsyncLocalStorage, and resolve when the browser answers.
// Fail closed: a closed socket or an expired prompt resolves to "deny".

interface PendingPermission {
  ws: WebSocket;
  settle: (decision: ConfirmationDecision) => void;
}

const pendingPermissions = new Map<string, PendingPermission>();
const runContext = new AsyncLocalStorage<WebSocket>();

setConfirmer((question, timeoutMs) => {
  const ws = runContext.getStore();
  if (!ws) return Promise.resolve<ConfirmationDecision>('deny');

  return new Promise<ConfirmationDecision>((resolve) => {
    const id = randomUUID();
    const timer = setTimeout(() => {
      pendingPermissions.delete(id);
      resolve('deny');
    }, timeoutMs);
    // Do not let a pending prompt keep the process alive on shutdown.
    if (typeof timer.unref === 'function') timer.unref();

    pendingPermissions.set(id, {
      ws,
      settle: (decision) => {
        clearTimeout(timer);
        pendingPermissions.delete(id);
        resolve(decision === 'allow' || decision === 'allow-session' ? decision : 'deny');
      },
    });
    safeSend(ws, { type: 'permission_request', id, question, timeoutMs });
  });
});

function denyPermissionsFor(ws: WebSocket): void {
  for (const pending of pendingPermissions.values()) {
    if (pending.ws === ws) pending.settle('deny');
  }
}

// ── Sessions ─────────────────────────────────────────────────────

interface ClientSession {
  agent: Agent;
  ws: WebSocket;
  /** True while `agent.run()` is in flight — one prompt at a time per socket. */
  busy: boolean;
  /** Persistent session id from sessionStore, set after the first saved turn. */
  sessionId?: string;
}

const sessions = new Map<WebSocket, ClientSession>();

function sessionSummary(session: {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: unknown[];
}) {
  return {
    id: session.id,
    title: session.title,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    messageCount: session.messages.length,
  };
}

wss.on('connection', (ws: WebSocket) => {
  if (sessions.size >= MAX_SESSIONS) {
    safeSend(ws, { type: 'error', error: `Too many concurrent sessions (max ${MAX_SESSIONS}).` });
    ws.close(1013, 'Too many connections');
    return;
  }

  console.log('[WebSocket] Client connected');

  const agent = new Agent();
  const session: ClientSession = { agent, ws, busy: false };

  agent.setCallbacks({
    onAgentText(text) {
      safeSend(ws, { type: 'assistant_text', text });
    },
    onAgentDelta(text) {
      safeSend(ws, { type: 'assistant_delta', text });
    },
    onThinkingDelta(text) {
      safeSend(ws, { type: 'thinking_delta', text });
    },
    onToolBatch(total) {
      safeSend(ws, { type: 'tool_batch', total });
    },
    onToolStart(name, args) {
      safeSend(ws, { type: 'tool_call', toolName: name, args });
    },
    onToolResult(name, output, isError) {
      safeSend(ws, { type: 'tool_result', toolName: name, result: output, isError });
    },
    onQuestion(q, options) {
      safeSend(ws, { type: 'question', question: q, options });
    },
    onError(err) {
      console.error('[Agent] Error:', err);
      safeSend(ws, { type: 'error', error: err });
    },
  });

  sessions.set(ws, session);

  safeSend(ws, {
    type: 'connected',
    message: 'Connected to CY Web Server',
    sessionId: session.sessionId ?? null,
  });

  ws.on('message', async (data: Buffer | string) => {
    try {
      const raw = data.toString();
      if (raw.length > MAX_WS_PAYLOAD) {
        safeSend(ws, { type: 'error', error: 'Message too large' });
        return;
      }

      const message = JSON.parse(raw) as BridgeMessageLike;
      const current = sessions.get(ws);

      if (!current) {
        safeSend(ws, { type: 'error', error: 'Session not found' });
        return;
      }

      switch (message.type) {
        case 'prompt': {
          const prompt = message.prompt || '';
          if (typeof prompt !== 'string' || !prompt.trim()) {
            safeSend(ws, { type: 'error', error: 'Invalid prompt' });
            return;
          }
          // Serialise runs: two concurrent `agent.run()` calls share one
          // transcript and corrupt each other's state.
          if (current.busy) {
            safeSend(ws, { type: 'error', error: 'A prompt is already running on this session.' });
            return;
          }

          current.busy = true;
          safeSend(ws, { type: 'status', status: 'processing' });

          try {
            const startTime = Date.now();
            // Tag this async chain with the socket so permission prompts can
            // be routed back to the right browser tab.
            await runContext.run(ws, () => current.agent.run(prompt));
            console.log('[Agent] Completed in', Date.now() - startTime + 'ms');
            try {
              current.sessionId = await saveSession(current.agent.exportMessages(), current.sessionId);
              safeSend(ws, { type: 'session_saved', sessionId: current.sessionId });
            } catch (err) {
              console.error('[Session] Save failed:', err);
            }
            safeSend(ws, { type: 'status', status: 'completed' });
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.error('[Agent] Run failed:', errMsg);
            safeSend(ws, { type: 'error', error: errMsg });
            safeSend(ws, { type: 'status', status: 'error' });
          } finally {
            current.busy = false;
          }
          break;
        }

        case 'answer': {
          const answer = typeof message.answer === 'string' ? message.answer : '';
          current.agent.answerQuestion(answer);
          safeSend(ws, { type: 'status', status: 'answered' });
          break;
        }

        case 'permission_response': {
          const id = typeof message.id === 'string' ? message.id : '';
          const pending = pendingPermissions.get(id);
          if (pending) {
            const decision: ConfirmationDecision =
              message.decision === 'allow' || message.decision === 'allow-session' ? message.decision : 'deny';
            pending.settle(decision);
            safeSend(ws, { type: 'status', status: 'permission_answered' });
          }
          break;
        }

        case 'cancel': {
          // Cancel whichever stage is currently blocking: a pending question,
          // the streaming loop, or running tools.
          current.agent.cancelQuestion();
          current.agent.stopThinking();
          current.agent.cancelRunningTools();
          safeSend(ws, { type: 'status', status: 'cancelled' });
          break;
        }

        case 'reset': {
          if (current.busy) {
            safeSend(ws, { type: 'error', error: 'Cannot reset while a prompt is running.' });
            return;
          }
          current.agent.reset();
          current.sessionId = undefined;
          safeSend(ws, { type: 'status', status: 'reset' });
          break;
        }

        case 'list_sessions': {
          const list = await listSessions();
          safeSend(ws, { type: 'sessions', sessions: list });
          break;
        }

        case 'load_session': {
          if (current.busy) {
            safeSend(ws, { type: 'error', error: 'Cannot load a session while a prompt is running.' });
            return;
          }
          const id = typeof message.id === 'string' ? message.id : '';
          const loaded = id ? await loadSession(id) : null;
          if (!loaded) {
            safeSend(ws, { type: 'error', error: 'Session not found' });
            break;
          }
          current.agent.reset();
          current.agent.loadMessages(loaded.messages);
          current.sessionId = loaded.id;
          safeSend(ws, {
            type: 'session_loaded',
            session: sessionSummary(loaded),
            messages: loaded.messages,
          });
          break;
        }

        default:
          safeSend(ws, { type: 'error', error: `Unknown message type: ${String(message.type)}` });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error('[WebSocket] Parse error:', errMsg);
      safeSend(ws, { type: 'error', error: `Failed: ${errMsg}` });
    }
  });

  ws.on('close', () => {
    console.log('[WebSocket] Client disconnected');
    denyPermissionsFor(ws);
    sessions.delete(ws);
  });

  ws.on('error', (err) => {
    console.error('[WebSocket] Connection error:', err.message);
    denyPermissionsFor(ws);
    sessions.delete(ws);
  });
});

function safeSend(ws: WebSocket, data: unknown) {
  try {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  } catch {
    // ignore send errors
  }
}

async function start() {
  await loadLocalConfig();
  const apiKey = config.apiKey || process.env['CY_API_KEY'] || process.env['DEEPSEEK_API_KEY'] || '';
  if (!apiKey) {
    console.error('[Server] No API key found. Set CY_API_KEY or DEEPSEEK_API_KEY env var.');
    process.exit(1);
  }
  setSessionApiKey(apiKey);

  // The web login token defaults to the DeepSeek API key; CY_WEB_TOKEN overrides it.
  AUTH_TOKEN = resolveAuthToken(apiKey);

  // Use DeepSeek API directly (local proxy may not be running)
  const baseURL = config.baseURL || process.env['CY_BASE_URL'] || 'https://api.deepseek.com/v1';
  process.env['CY_BASE_URL'] = baseURL;

  httpServer.listen(PORT, HOST, () => {
    console.log(`[Server] HTTP: http://${HOST}:${PORT}`);
    console.log(`[Server] WS:   ws://${HOST}:${PORT}/ws?token=<token>`);
    console.log(`[Server] Static: ${CLIENT_DIR}`);
    const authSource = (process.env['CY_WEB_TOKEN'] || '').trim()
      ? 'CY_WEB_TOKEN'
      : apiKey
        ? 'DeepSeek API key'
        : 'ephemeral token';
    console.log(`[Server] Auth:  ${authSource}`);
    console.log(`[Server] Model: ${config.model}`);
    console.log(`[Server] URL:   ${baseURL}`);
    console.log(`[Server] Key:   ${config.apiKey ? 'SET (len=' + config.apiKey.length + ')' : 'EMPTY'}`);
    if (HOST !== '127.0.0.1' && HOST !== 'localhost' && HOST !== '::1') {
      console.warn(
        `[Server] ⚠️  Bound to ${HOST} (not loopback) — anyone who can reach this port and knows the token can run commands locally.`,
      );
    }
  });
}

start().catch((err) => {
  console.error('[Server] Fatal:', err);
  process.exit(1);
});
