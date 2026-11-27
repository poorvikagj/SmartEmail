import { useCallback, useEffect, useState } from "react";

type Status = {
  connected: boolean;
  active: boolean;
  gmailConfigured: boolean;
  groqConfigured: boolean;
  pendingCount: number;
  lastError?: string;
};

type Draft = {
  id: string;
  kind: "reply" | "compose";
  sender: string;
  subject: string;
  receivedAt: string;
  originalText: string;
  reply: string;
  status: "pending" | "sending" | "sent" | "failed";
  error?: string;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
  return data as T;
}

export default function App() {
  const [status, setStatus] = useState<Status>();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [composeTo, setComposeTo] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeInstructions, setComposeInstructions] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [nextStatus, nextDrafts] = await Promise.all([
        request<Status>("/api/status"),
        request<Draft[]>("/api/drafts"),
      ]);
      setStatus(nextStatus);
      setDrafts(nextDrafts);
      setReplies((current) => {
        const next = { ...current };
        for (const draft of nextDrafts) {
          if (!(draft.id in next)) next[draft.id] = draft.reply;
        }
        return next;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load app status.");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function toggleMonitoring() {
    if (!status) return;
    setBusy(true);
    setError(undefined);
    try {
      await request(status.active ? "/api/monitor/stop" : "/api/monitor/start", {
        method: "POST",
        body: "{}",
      });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not change monitoring state.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(draftId: string) {
    setBusy(true);
    setError(undefined);
    try {
      await request(`/api/drafts/${encodeURIComponent(draftId)}/send`, {
        method: "POST",
        body: JSON.stringify({ reply: replies[draftId] ?? "" }),
      });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send this reply.");
    } finally {
      setBusy(false);
    }
  }

  async function generateEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await request<Draft>("/api/compose/generate", {
        method: "POST",
        body: JSON.stringify({
          to: composeTo,
          subject: composeSubject,
          instructions: composeInstructions,
        }),
      });
      setComposeInstructions("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate an email.");
    } finally {
      setBusy(false);
    }
  }

  const missingSetup = status && (!status.gmailConfigured || !status.groqConfigured);

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Smart Reply home">
          <span className="brand-mark">S</span>
          <span>smart<span className="brand-light">reply</span></span>
        </a>
        <span className="local-badge"><span /> Private & local</span>
      </header>

      <section className="hero">
        <div>
          <p className="eyebrow">YOUR AI EMAIL ASSISTANT</p>
          <h1>Make every reply<br /><span>feel effortless.</span></h1>
          <p className="hero-copy">
            Groq writes and sends replies to new Gmail messages while monitoring is active.
            New emails you compose are still reviewed by you before sending.
          </p>
          {error && <div className="error-banner" role="alert">{error}</div>}
          {status?.lastError && !error && (
            <div className="error-banner" role="alert">{status.lastError}</div>
          )}
        </div>
        <aside className={`control-card ${status?.active ? "is-active" : ""}`}>
          <div className="control-heading">
            <span className="control-icon">✳</span>
            <span className={`state-pill ${status?.active ? "on" : ""}`}>
              <span />{status?.active ? "Monitoring" : "Paused"}
            </span>
          </div>
          <h2>{status?.active ? "Inbox is being watched" : "Your inbox is on standby"}</h2>
          <p>
            {status?.active
              ? "New inbox messages are checked every 15 seconds and replied to automatically. Stop monitoring to pause."
              : "Monitoring only runs while you start it here. Stop it any time to pause inbox checks."}
          </p>
          {!status?.connected ? (
            status?.gmailConfigured ? (
              <a className="primary-button" href="/api/auth/google">
                <GoogleIcon /> Connect Gmail
              </a>
            ) : (
              <button className="primary-button" disabled>
                <GoogleIcon /> Connect Gmail
              </button>
            )
          ) : (
            <button
              className={`primary-button ${status.active ? "stop-button" : ""}`}
              onClick={() => void toggleMonitoring()}
              disabled={busy || Boolean(missingSetup)}
            >
              {status.active ? "Pause monitoring" : "Start monitoring"}
              <span aria-hidden="true">{status.active ? "Ⅱ" : "→"}</span>
            </button>
          )}
          {status?.connected && (
            <div className="connected-note"><span className="check-mark">✓</span> Gmail connected</div>
          )}
          {missingSetup && (
            <p className="setup-hint">
              {!status?.gmailConfigured && <>Add Gmail OAuth credentials; </>}
              {!status?.groqConfigured && <>add GROQ_API_KEY; </>}
              then restart the app.
            </p>
          )}
        </aside>
      </section>

      <section className="workspace">
        <div className="section-heading">
          <div>
            <p className="eyebrow">EMAIL WORKSPACE</p>
            <h2>Email activity <span className="count">{drafts.filter((draft) => draft.status === "pending").length}</span></h2>
          </div>
          <span className="review-note"><span>✦</span> Replies auto-send while active</span>
        </div>
        <form className="compose-card" onSubmit={(event) => void generateEmail(event)}>
          <div className="compose-title">
            <span className="compose-icon">✎</span>
            <div>
              <h3>Write a new email</h3>
              <p>Describe what you want to say and Groq will draft it for you.</p>
            </div>
          </div>
          <div className="compose-fields">
            <label>
              To
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={composeTo}
                onChange={(event) => setComposeTo(event.target.value)}
              />
            </label>
            <label>
              Subject
              <input
                required
                placeholder="Email subject"
                value={composeSubject}
                onChange={(event) => setComposeSubject(event.target.value)}
              />
            </label>
          </div>
          <label className="instructions-field">
            What should the email say?
            <textarea
              required
              rows={3}
              maxLength={6000}
              placeholder="For example: Thank them for the meeting and ask if Tuesday afternoon works for a follow-up."
              value={composeInstructions}
              onChange={(event) => setComposeInstructions(event.target.value)}
            />
          </label>
          <div className="compose-actions">
            <span>{status?.groqConfigured ? "Your message will be saved as a draft for review." : "Add GROQ_API_KEY to .env to generate email drafts."}</span>
            <button className="send-button" type="submit" disabled={busy || !status?.groqConfigured}>
              Generate draft <span aria-hidden="true">✦</span>
            </button>
          </div>
        </form>
        {drafts.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">✉</span>
            <h3>No drafts yet</h3>
            <p>Connect Gmail and start monitoring. New messages will receive an automatic reply while the app is active.</p>
          </div>
        ) : (
          <div className="draft-list">
            {drafts.map((draft) => (
              <article className="draft-card" key={draft.id}>
                <div className="draft-header">
                  <div className="sender-avatar">{(draft.sender[0] || "?").toUpperCase()}</div>
                  <div className="sender-info">
                    <strong>{draft.sender}</strong>
                    <span>{draft.subject}</span>
                  </div>
                  <span className={`draft-status ${draft.status}`}>{draft.status}</span>
                  <time>{new Date(draft.receivedAt).toLocaleString()}</time>
                </div>
                <div className="email-preview">
                  <p className="preview-label">{draft.kind === "compose" ? "YOUR INSTRUCTIONS" : "ORIGINAL MESSAGE"}</p>
                  <p>{draft.originalText.slice(0, 360)}{draft.originalText.length > 360 ? "…" : ""}</p>
                </div>
                {draft.status === "pending" && draft.kind === "compose" ? (
                  <>
                    <label className="preview-label" htmlFor={`reply-${draft.id}`}>
                      {draft.kind === "compose" ? "AI-GENERATED EMAIL · EDIT BEFORE SENDING" : "AI-GENERATED REPLY · EDIT BEFORE SENDING"}
                    </label>
                    <textarea
                      id={`reply-${draft.id}`}
                      value={replies[draft.id] ?? draft.reply}
                      onChange={(event) => setReplies((current) => ({ ...current, [draft.id]: event.target.value }))}
                      rows={5}
                    />
                    {draft.error && <p className="draft-error" role="alert">{draft.error}</p>}
                    <div className="draft-actions">
                      <span>Composed emails are only sent when you choose to send them.</span>
                      <button
                        className="send-button"
                        onClick={() => void sendReply(draft.id)}
                        disabled={
                          busy ||
                          !status?.connected ||
                          !(replies[draft.id] ?? draft.reply).trim()
                        }
                      >
                        {draft.kind === "compose" ? "Send email" : "Review & send"} <span aria-hidden="true">↗</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className={`status-message ${draft.status}`}>
                    {draft.status === "sent"
                      ? draft.kind === "reply" ? "Reply sent automatically." : "Email sent."
                      : draft.status === "sending"
                        ? draft.kind === "reply" ? "Sending automatic reply…" : "Sending email…"
                        : draft.error}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <footer>
        <span>Powered by Groq · Gmail API</span>
        <span>Your credentials stay on this device</span>
      </footer>
    </main>
  );
}

function GoogleIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="google-icon">
    <path fill="#4285F4" d="M21.35 12.22c0-.72-.06-1.42-.18-2.09H12v3.96h5.23a4.47 4.47 0 0 1-1.94 2.93v2.43h3.14c1.84-1.69 2.92-4.18 2.92-7.23Z" />
    <path fill="#34A853" d="M12 21.75c2.64 0 4.85-.88 6.46-2.38l-3.14-2.43c-.87.58-1.99.92-3.32.92-2.55 0-4.72-1.72-5.5-4.04H3.25v2.5A9.75 9.75 0 0 0 12 21.75Z" />
    <path fill="#FBBC05" d="M6.5 13.82a5.86 5.86 0 0 1 0-3.64v-2.5H3.25a9.75 9.75 0 0 0 0 8.64l3.25-2.5Z" />
    <path fill="#EA4335" d="M12 6.14c1.44 0 2.73.5 3.75 1.49l2.81-2.81C16.85 3.2 14.64 2.25 12 2.25a9.75 9.75 0 0 0-8.75 5.43l3.25 2.5c.78-2.32 2.95-4.04 5.5-4.04Z" />
  </svg>;
}
