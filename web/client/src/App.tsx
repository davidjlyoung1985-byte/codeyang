import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import './App.css';
import type { ClientMessage, QuestionOption, ServerEvent, SessionSummary } from './protocol';
import { formatJson, historyToTimeline, messageItem, toolItem, truncate, type TimelineItem } from './timeline';

const TOKEN_STORAGE_KEY = 'codeyang_web_token';
const MAX_RECONNECT_ATTEMPTS = 3;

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

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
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
          <h1>CodeYang Web</h1>
          <p>输入服务端启动时打印的访问令牌（CODEYANG_WEB_TOKEN）。</p>
          <input
            type="password"
            value={tokenDraft}
            onChange={(e) => setTokenDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleTokenSubmit();
            }}
            placeholder="粘贴 token"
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
      return (
        <div key={item.id} className={`message message-${item.role}${item.isError ? ' message-error' : ''}`}>
          <div className="message-role">{item.role}</div>
          <div className="message-content">{item.content}</div>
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

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <button
            className="icon-button"
            onClick={() => setShowSessions((v) => !v)}
            title="会话列表"
            aria-label="会话列表"
          >
            ☰
          </button>
          <h1>CodeYang Web</h1>
        </div>
        <div className="header-right">
          {sessionId && <span className="session-id">会话 {sessionId.slice(0, 8)}</span>}
          <span className="status">
            <span className={`status-dot ${connection}`}></span>
            {connection === 'connected' ? '已连接' : connection === 'connecting' ? '连接中…' : '已断开'}
          </span>
          <button className="link-button" onClick={handleChangeToken}>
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
              <button className="link-button" onClick={refreshSessions}>
                刷新
              </button>
            </div>
            <button className="new-session" onClick={handleReset} disabled={connection !== 'connected' || busy}>
              ＋ 新会话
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
                      {s.messageCount} 条 · {formatTime(s.updatedAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}

        <main className="main">
          <div className="messages">
            {items.map(renderItem)}
            {thinking && (
              <details className="thinking-block">
                <summary>思考过程</summary>
                <pre>{thinking}</pre>
              </details>
            )}
            {streaming && (
              <div className="message message-assistant">
                <div className="message-role">assistant</div>
                <div className="message-content">{streaming}</div>
              </div>
            )}
            {busy && !streaming && !thinking && (
              <div className="message message-system">
                <div className="message-content">思考中…</div>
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
            <div ref={bottomRef} />
          </div>

          <div className="input-area">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="输入消息…（Enter 发送，Shift+Enter 换行）"
              disabled={connection !== 'connected' || busy}
              rows={3}
            />
            <div className="buttons">
              <button
                className="send-button"
                onClick={handleSend}
                disabled={connection !== 'connected' || busy || !input.trim()}
              >
                {busy ? '运行中…' : '发送'}
              </button>
              {busy && (
                <button className="btn-cancel" onClick={handleCancel}>
                  取消
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
