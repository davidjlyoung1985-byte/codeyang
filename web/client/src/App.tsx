import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import './App.css';
import { RichText } from './markdown';
import type { ClientMessage, QuestionOption, ServerEvent, SessionSummary } from './protocol';
import { formatJson, historyToTimeline, messageItem, toolItem, truncate, type TimelineItem } from './timeline';

const TOKEN_STORAGE_KEY = 'codeyang_web_token';
const MAX_RECONNECT_ATTEMPTS = 3;

/* ── Small stroke-based icons ───────────────────────────────────── */

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const MenuIcon = () => (
  <Icon>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Icon>
);

const PlusIcon = () => (
  <Icon size={15}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

const RefreshIcon = () => (
  <Icon size={15}>
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v6h-6" />
  </Icon>
);

const SendIcon = () => (
  <Icon size={15}>
    <path d="M12 19V5" />
    <path d="m5 12 7-7 7 7" />
  </Icon>
);

const BoltIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M13 2 4.6 13.1c-.3.4 0 .9.5.9H10l-1 7.5c0 .5.6.8 1 .4l8.4-11.1c.3-.4 0-.9-.5-.9H13l1-7.5c0-.5-.6-.8-1-.4Z" />
  </svg>
);

const SUGGESTIONS: Array<{ icon: string; title: string; prompt: string }> = [
  { icon: '🧭', title: '了解这个项目', prompt: '这个仓库是做什么的？请介绍整体架构与主要模块' },
  { icon: '🧪', title: '运行测试', prompt: '运行这个项目的测试，并总结失败或跳过的用例' },
  { icon: '🧹', title: '检查代码', prompt: '帮我看一下这个仓库最近的代码质量问题，并给出改进建议' },
  { icon: '📄', title: '总结会话', prompt: '总结当前会话的进展与待办事项' },
];

/** Token from `?token=` (saved + stripped from the URL) or from localStorage. */
function readInitialToken(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('token');
    if (fromUrl) {
      localStorage.setItem(TOKEN_STORAGE_KEY, fromUrl);
      params.delete('token');
      const query = params.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
      );
      return fromUrl;
    }
    return localStorage.getItem(TOKEN_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function relativeTime(iso: string): string {
  const date = new Date(iso);
  const time = date.getTime();
  if (Number.isNaN(time)) return iso;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const diff = Date.now() - time;
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
  return date.toLocaleDateString();
}

type ConnectionState = 'connecting' | 'connected' | 'disconnected';

function App() {
  const [token, setToken] = useState<string>(readInitialToken);
  const [tokenDraft, setTokenDraft] = useState('');
  const [connection, setConnection] = useState<ConnectionState>('disconnected');
  const [authFailed, setAuthFailed] = useState(false);

  const [items, setItems] = useState<TimelineItem[]>([]);
  const [streaming, setStreaming] = useState('');
  const [thinking, setThinking] = useState('');
  const [busy, setBusy] = useState(false);

  const [input, setInput] = useState('');
  const [question, setQuestion] = useState<{ question: string; options?: QuestionOption[] } | null>(null);
  const [answerDraft, setAnswerDraft] = useState('');
  const [permission, setPermission] = useState<{ id: string; question: string } | null>(null);

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showSessions, setShowSessions] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const handlerRef = useRef<(event: ServerEvent) => void>(() => {});

  const send = useCallback((message: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);

  const handleEvent = useCallback(
    (event: ServerEvent) => {
      switch (event.type) {
        case 'connected':
          setSessionId(event.sessionId ?? null);
          break;

        case 'assistant_text':
        case 'assistant_delta': {
          const text = event.text ?? '';
          if (!text) break;
          streamRef.current += text;
          setStreaming(streamRef.current);
          break;
        }

        case 'thinking_delta': {
          const text = event.text ?? '';
          if (text) setThinking((prev) => prev + text);
          break;
        }

        case 'tool_call':
          setItems((prev) => [...prev, toolItem(event.toolName, truncate(formatJson(event.args ?? {})))]);
          break;

        case 'tool_result':
          setItems((prev) => {
            for (let i = prev.length - 1; i >= 0; i--) {
              const candidate = prev[i];
              if (candidate.kind === 'tool' && candidate.name === event.toolName && candidate.status === 'running') {
                const copy = [...prev];
                copy[i] = {
                  ...candidate,
                  status: event.isError ? 'error' : 'done',
                  output: truncate(event.result ?? ''),
                };
                return copy;
              }
            }
            const created = toolItem(event.toolName, '', event.isError ? 'error' : 'done');
            if (created.kind === 'tool') created.output = truncate(event.result ?? '');
            return [...prev, created];
          });
          break;

        case 'question':
          setQuestion({ question: event.question, options: event.options });
          setAnswerDraft('');
          break;

        case 'permission_request':
          setPermission({ id: event.id, question: event.question });
          break;

        case 'error':
          setItems((prev) => [...prev, messageItem('system', `错误: ${event.error}`, true)]);
          break;

        case 'status':
          switch (event.status) {
            case 'processing':
              setBusy(true);
              break;
            case 'completed':
            case 'error':
            case 'cancelled': {
              const text = streamRef.current;
              streamRef.current = '';
              setStreaming('');
              setThinking('');
              setBusy(false);
              if (event.status !== 'cancelled') setQuestion(null);
              setPermission(null);
              if (text) setItems((prev) => [...prev, messageItem('assistant', text)]);
              break;
            }
            case 'reset':
              streamRef.current = '';
              setStreaming('');
              setThinking('');
              setItems([]);
              setBusy(false);
              setQuestion(null);
              setPermission(null);
              setSessionId(null);
              break;
            case 'answered':
              setQuestion(null);
              break;
            case 'permission_answered':
              setPermission(null);
              break;
            default:
              break;
          }
          break;

        case 'session_saved':
          setSessionId(event.sessionId);
          send({ type: 'list_sessions' });
          break;

        case 'sessions':
          setSessions(event.sessions);
          break;

        case 'session_loaded':
          streamRef.current = '';
          setStreaming('');
          setThinking('');
          setBusy(false);
          setQuestion(null);
          setPermission(null);
          setSessionId(event.session.id);
          setItems(historyToTimeline(event.messages));
          break;

        default:
          break;
      }
    },
    [send],
  );

  handlerRef.current = handleEvent;

  // ── WebSocket lifecycle: connect, auto-reconnect (bounded), cleanup ──
  useEffect(() => {
    if (!token) return;

    let disposed = false;
    let reconnectTimer: number | undefined;
    let failures = 0;

    const connect = (): void => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`);
      wsRef.current = ws;
      setConnection('connecting');

      ws.onopen = () => {
        if (disposed) return;
        failures = 0;
        setAuthFailed(false);
        setConnection('connected');
        ws.send(JSON.stringify({ type: 'list_sessions' } satisfies ClientMessage));
      };

      ws.onmessage = (event) => {
        let data: ServerEvent;
        try {
          data = JSON.parse(String(event.data)) as ServerEvent;
        } catch {
          return;
        }
        handlerRef.current?.(data);
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnection('disconnected');
        failures += 1;
        if (failures >= MAX_RECONNECT_ATTEMPTS) {
          setAuthFailed(true);
          return;
        }
        reconnectTimer = window.setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        if (ws.readyState !== WebSocket.CLOSED) ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [items, streaming, thinking, question, permission]);

  // ── Actions ──────────────────────────────────────────────────────
  const handleSend = (): void => {
    const text = input.trim();
    if (!text || busy || connection !== 'connected') return;
    if (!send({ type: 'prompt', prompt: text })) return;
    streamRef.current = '';
    setStreaming('');
    setThinking('');
    setQuestion(null);
    setPermission(null);
    setInput('');
    setBusy(true);
    setItems((prev) => [...prev, messageItem('user', text)]);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const handleCancel = (): void => {
    send({ type: 'cancel' });
  };

  const handleReset = (): void => {
    send({ type: 'reset' });
  };

  const handleAnswer = (answer: string): void => {
    const value = answer.trim();
    if (!value) return;
    send({ type: 'answer', answer: value });
    setQuestion(null);
    setAnswerDraft('');
    setItems((prev) => [...prev, messageItem('user', value)]);
  };

  const handlePermission = (decision: 'allow' | 'allow-session' | 'deny'): void => {
    if (!permission) return;
    send({ type: 'permission_response', id: permission.id, decision });
    setPermission(null);
    const label = decision === 'allow' ? '已允许一次' : decision === 'allow-session' ? '已允许（本次会话）' : '已拒绝';
    setItems((prev) => [...prev, messageItem('system', `权限确认：${label}`)]);
  };

  const refreshSessions = (): void => {
    send({ type: 'list_sessions' });
  };

  const handleLoadSession = (id: string): void => {
    if (busy) return;
    send({ type: 'load_session', id });
    setShowSessions(false);
  };

  const handleChangeToken = (): void => {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    streamRef.current = '';
    setStreaming('');
    setThinking('');
    setItems([]);
    setSessions([]);
    setSessionId(null);
    setQuestion(null);
    setPermission(null);
    setBusy(false);
    setAuthFailed(false);
    setConnection('disconnected');
    setTokenDraft(token);
    setToken('');
  };

  const handleTokenSubmit = (): void => {
    const value = tokenDraft.trim();
    if (!value) return;
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, value);
    } catch {
      // ignore storage errors
    }
    setAuthFailed(false);
    setToken(value);
  };

  // ── Token gate ──────────────────────────────────────────────────
  if (!token) {
    return (
      <div className="token-gate">
        <div className="token-card">
          <div className="brand-mark" aria-hidden="true">
            <BoltIcon size={26} />
          </div>
          <h1>CodeYang Web</h1>
          <p>
            输入你的 <code>DeepSeek API Key</code> 作为访问令牌（服务端显式配置了 <code>CODEYANG_WEB_TOKEN</code>{' '}
            时则输入该令牌）。
          </p>
          <input
            type="password"
            value={tokenDraft}
            onChange={(e) => setTokenDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleTokenSubmit();
            }}
            placeholder="粘贴 DeepSeek API Key"
            autoFocus
          />
          <button onClick={handleTokenSubmit} disabled={!tokenDraft.trim()}>
            连接
          </button>
        </div>
      </div>
    );
  }

  const renderItem = (item: TimelineItem) => {
    if (item.kind === 'message') {
      const isAssistant = item.role === 'assistant';
      return (
        <div key={item.id} className={`message message-${item.role}${item.isError ? ' message-error' : ''}`}>
          {isAssistant && (
            <div className="avatar" aria-hidden="true">
              CY
            </div>
          )}
          <div className="message-body">
            {isAssistant ? (
              <div className="message-content rich">
                <RichText text={item.content} />
              </div>
            ) : (
              <div className="message-content">{item.content}</div>
            )}
          </div>
        </div>
      );
    }
    const statusLabel = item.status === 'running' ? '运行中' : item.status === 'done' ? '完成' : '失败';
    const statusIcon = item.status === 'running' ? '⟳' : item.status === 'done' ? '✓' : '✗';
    return (
      <details key={item.id} className={`tool-card tool-${item.status}`}>
        <summary>
          <span className="tool-icon">{statusIcon}</span>
          <span className="tool-name">{item.name}</span>
          <span className="tool-status">{statusLabel}</span>
        </summary>
        {item.args && <pre className="tool-args">{item.args}</pre>}
        {item.output && <pre className="tool-output">{item.output}</pre>}
      </details>
    );
  };

  const composerHint =
    connection === 'connected'
      ? busy
        ? 'CodeYang 正在工作，可随时停止'
        : 'Enter 发送 · Shift+Enter 换行'
      : connection === 'connecting'
        ? '正在连接服务端…'
        : '连接已断开';

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <button
            className="icon-button"
            onClick={() => setShowSessions((v) => !v)}
            title="会话列表"
            aria-label="会话列表"
            aria-expanded={showSessions}
          >
            <MenuIcon />
          </button>
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <BoltIcon />
            </div>
            <div className="brand-text">
              <span className="brand-name">CodeYang</span>
              <span className="brand-sub">Web Console</span>
            </div>
          </div>
        </div>
        <div className="header-right">
          {sessionId && (
            <span className="session-id" title={sessionId}>
              会话 {sessionId.slice(0, 8)}
            </span>
          )}
          <span className="status" title="WebSocket 连接状态">
            <span className={`status-dot ${connection}`}></span>
            {connection === 'connected' ? '已连接' : connection === 'connecting' ? '连接中…' : '已断开'}
          </span>
          <button className="ghost-button" onClick={handleChangeToken}>
            更换令牌
          </button>
        </div>
      </header>

      {authFailed && (
        <div className="banner banner-error">
          无法建立 WebSocket 连接。令牌可能不正确或服务端未启动 —— 请检查后点击“更换令牌”。
        </div>
      )}

      <div className="layout">
        {showSessions && (
          <aside className="sidebar">
            <div className="sidebar-head">
              <span>会话</span>
              <button
                className="icon-button small"
                onClick={refreshSessions}
                title="刷新会话列表"
                aria-label="刷新会话列表"
              >
                <RefreshIcon />
              </button>
            </div>
            <button className="new-session" onClick={handleReset} disabled={connection !== 'connected' || busy}>
              <PlusIcon />
              新会话
            </button>
            <ul className="session-list">
              {sessions.length === 0 && <li className="empty">暂无保存的会话</li>}
              {sessions.map((s) => (
                <li key={s.id}>
                  <button
                    className={`session-item ${s.id === sessionId ? 'active' : ''}`}
                    onClick={() => handleLoadSession(s.id)}
                    disabled={connection !== 'connected' || busy}
                    title={s.title}
                  >
                    <span className="session-title">{s.title || '(未命名)'}</span>
                    <span className="session-meta">
                      {s.messageCount} 条 · {relativeTime(s.updatedAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}

        <main className="main">
          <div className="messages" aria-live="polite">
            {items.length === 0 && !streaming && !busy && !thinking && !question && !permission ? (
              <div className="empty-state">
                <div className="empty-mark" aria-hidden="true">
                  <BoltIcon size={28} />
                </div>
                <h2>需要我做什么？</h2>
                <p>输入任务，CodeYang 会调用工具在你的项目里完成它。也可以直接描述你想要的结果。</p>
                <div className="suggestions">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s.title}
                      className="suggestion"
                      onClick={() => {
                        setInput(s.prompt);
                        inputRef.current?.focus();
                      }}
                    >
                      <span className="suggestion-icon" aria-hidden="true">
                        {s.icon}
                      </span>
                      <span className="suggestion-text">
                        <strong>{s.title}</strong>
                        <span>{s.prompt}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {items.map(renderItem)}
                {thinking && (
                  <details className="thinking-block">
                    <summary>思考过程</summary>
                    <pre>{thinking}</pre>
                  </details>
                )}
                {streaming && (
                  <div className="message message-assistant">
                    <div className="avatar" aria-hidden="true">
                      CY
                    </div>
                    <div className="message-body">
                      <div className="message-content rich">
                        <RichText text={streaming} />
                      </div>
                    </div>
                  </div>
                )}
                {busy && !streaming && !thinking && (
                  <div className="typing-indicator" role="status" aria-label="思考中">
                    <span />
                    <span />
                    <span />
                  </div>
                )}
                {question && (
                  <div className="prompt-card question-card">
                    <div className="prompt-title">Agent 提问</div>
                    <div className="prompt-body">{question.question}</div>
                    {question.options && question.options.length > 0 ? (
                      <div className="prompt-options">
                        {question.options.map((opt) => (
                          <button key={opt.label} onClick={() => handleAnswer(opt.label)} title={opt.description}>
                            <strong>{opt.label}</strong>
                            {opt.description && <span>{opt.description}</span>}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="prompt-answer">
                        <input
                          value={answerDraft}
                          onChange={(e) => setAnswerDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAnswer(answerDraft);
                          }}
                          placeholder="输入回答…"
                          autoFocus
                        />
                        <button onClick={() => handleAnswer(answerDraft)} disabled={!answerDraft.trim()}>
                          回答
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {permission && (
                  <div className="prompt-card permission-card">
                    <div className="prompt-title">权限确认</div>
                    <div className="prompt-body">{permission.question}</div>
                    <div className="prompt-options permission-options">
                      <button onClick={() => handlePermission('allow')}>允许一次</button>
                      <button onClick={() => handlePermission('allow-session')}>本次会话始终允许</button>
                      <button className="danger" onClick={() => handlePermission('deny')}>
                        拒绝
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="composer">
            <div className="composer-box">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="输入消息…"
                disabled={connection !== 'connected' || busy}
                rows={2}
                aria-label="消息输入框"
              />
              <div className="composer-bar">
                <span className="composer-hint">{composerHint}</span>
                <div className="composer-actions">
                  {busy && (
                    <button className="btn-cancel" onClick={handleCancel}>
                      停止
                    </button>
                  )}
                  <button
                    className="send-button"
                    onClick={handleSend}
                    disabled={connection !== 'connected' || busy || !input.trim()}
                  >
                    {busy ? '运行中…' : '发送'}
                    <SendIcon />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
