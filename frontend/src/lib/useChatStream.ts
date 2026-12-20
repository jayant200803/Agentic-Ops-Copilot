import { useCallback, useRef, useState } from "react";
import { fetchEventSource } from "@microsoft/fetch-event-source";
import { authHeaders } from "@/lib/auth";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export type ToolCall = { name: string; args?: unknown; output?: string; done: boolean };
export type Source = { id: string; title: string; snippet: string };
export type ProposedAction = {
  name: string; args?: Record<string, unknown>; description?: string;
  sources?: Source[];       // articles the draft verifiably relied on (checked by the server)
  unsourced?: boolean;      // a reply that cites no real article
};
export type DecisionInput = { type: "approve" } | { type: "reject" } | { type: "edit"; edited_text: string };
export type Approval = { actions: ProposedAction[]; resolved?: "approve" | "reject" | "edit" };
export type Message = {
  role: "user" | "assistant";
  text: string;
  tools: ToolCall[];
  approval?: Approval;        // set when the agent paused for sign-off
  auto?: { titles: string[]; enabled_by: string };   // approved by a rule the team switched on, not by a click
};

class HttpError extends Error { constructor(public status: number) { super(`HTTP ${status}`); } }

/** What a person should read when a request fails, instead of a raw error. */
function friendly(err: unknown): string {
  const status = err instanceof HttpError ? err.status : 0;
  if (status === 401) return "Your session expired. Please sign in again.";
  if (status === 429) return "You're sending requests too quickly. Wait a moment and try again.";
  if (status === 403 || status === 404 || status === 409) return "This conversation can't be continued. Start a new investigation.";
  return "Couldn't reach the assistant. Check your connection and try again.";
}

export function useChatStream() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [streaming, setStreaming] = useState(false);
  const threadId = useRef<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  // patch the last (assistant) message immutably
  const patch = (fn: (a: Message) => Message) =>
    setMessages((m) => m.map((msg, i) => (i === m.length - 1 ? fn(msg) : msg)));

  // consume one SSE stream (shared by send + resume)
  const consume = useCallback(async (path: string, body: unknown) => {
    setStreaming(true);
    ctrl.current = new AbortController();
    try {
      await fetchEventSource(`${API}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify(body),
        signal: ctrl.current.signal,
        openWhenHidden: true,
        async onopen(res) { if (!res.ok) throw new HttpError(res.status); },
        onmessage(ev) {
          const e = JSON.parse(ev.data);
          switch (e.type) {
            case "thread": threadId.current = e.thread_id; break;
            case "token": patch((a) => ({ ...a, text: a.text + e.text })); break;
            case "tool_start":
              patch((a) => ({ ...a, tools: [...a.tools, { name: e.name, args: e.args, done: false }] }));
              break;
            case "tool_end":
              patch((a) => {
                const tools = [...a.tools];
                for (let i = tools.length - 1; i >= 0; i--)
                  if (tools[i].name === e.name && !tools[i].done) {
                    tools[i] = { ...tools[i], output: e.output, done: true }; break;
                  }
                return { ...a, tools };
              });
              break;
            case "auto_approved":
              patch((a) => ({ ...a, auto: { titles: e.titles, enabled_by: e.enabled_by } }));
              break;
            case "approval_required":
              threadId.current = e.thread_id;
              patch((a) => ({ ...a, approval: { actions: e.actions } }));
              break;
            case "error":
              patch((a) => ({ ...a, text: a.text + `\n\n⚠️ ${e.message}` }));
              break;
          }
        },
        onclose() { setStreaming(false); },
        onerror(err) { setStreaming(false); throw err; },
      });
    } catch (err) {
      setStreaming(false);
      if (!ctrl.current?.signal.aborted)        // not the user pressing Stop
        patch((a) => ({ ...a, text: a.text + `

${friendly(err)}` }));
    }
  }, []);

  const send = useCallback(async (text: string) => {
    setMessages((m) => [...m, { role: "user", text, tools: [] },
                              { role: "assistant", text: "", tools: [] }]);
    await consume("/api/chat", { message: text, thread_id: threadId.current });
  }, [consume]);

  // approve / reject the pending action, then stream the continuation
  // one decision per proposed action: the server refuses any other count
  const decide = useCallback(async (decisions: DecisionInput[]) => {
    const resolved = decisions.some((d) => d.type === "edit") ? "edit"
      : decisions.every((d) => d.type === "reject") ? "reject" : "approve";
    patch((a) => (a.approval ? { ...a, approval: { ...a.approval, resolved } } : a));
    await consume("/api/chat/resume", { thread_id: threadId.current, decisions });
  }, [consume]);

  const stop = useCallback(() => ctrl.current?.abort(), []);
  const reset = useCallback(() => {
    ctrl.current?.abort();
    threadId.current = null;
    setMessages([]);
    setStreaming(false);
  }, []);
  return { messages, streaming, send, decide, stop, reset };
}
