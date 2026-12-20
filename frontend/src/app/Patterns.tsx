import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/Seo";
import { authEnabled, authHeaders, useSession } from "@/lib/auth";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Ticket = { id: string; subject: string; body: string; customer: string };
type Cluster = { id: string; label: string; size: number; tickets: Ticket[] };
type Draft = { reply_text: string; unsourced: boolean; sources: { id: string; title: string; snippet: string }[] };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${API}/api/clusters${path}`, {
    method: body ? "POST" : "GET",
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(await authHeaders()) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    const d = (await r.json().catch(() => ({}))).detail;
    throw new Error(typeof d === "string" ? d : "Something went wrong. Please try again.");
  }
  return r.json();
}

export default function Patterns() {
  const { session, loading } = useSession();
  if (authEnabled && loading) return <div className="min-h-dvh bg-background" />;
  if (authEnabled && !session) return <Navigate to="/login" replace />;
  return <Groups />;
}

function Groups() {
  const [clusters, setClusters] = useState<Cluster[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const load = () => api<Cluster[]>("").then((c) => { setClusters(c); setState("ready"); }).catch(() => setState("error"));
  useEffect(() => { load(); }, []);

  return (
    <div className="min-h-dvh bg-background">
      <Seo title="Patterns" path="/app/patterns" />
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link to="/" aria-label="Home"><Logo /></Link>
          <Link to="/app" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to workspace
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="font-serif text-4xl font-medium tracking-[-0.03em] sm:text-5xl">
          One reply, <span className="italic">many tickets</span>
        </h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Open tickets that look alike are grouped here. Draft one reply, review it, and approve it once. Each customer still gets their own
          email, their own greeting and their own entry in Activity.
        </p>
        <ul className="mt-10 space-y-4">
          {state === "loading" && <li className="text-sm text-muted-foreground">Looking for patterns…</li>}
          {state === "error" && <li className="text-sm text-muted-foreground">Couldn’t load patterns. Is the API running?</li>}
          {state === "ready" && clusters?.length === 0 && <li className="rounded-3xl border border-border bg-card p-6 text-sm text-muted-foreground">No groups of look-alike open tickets right now.</li>}
          {clusters?.map((c) => <ClusterCard key={c.id} cluster={c} onSent={load} />)}
        </ul>
      </main>
    </div>
  );
}

function ClusterCard({ cluster, onSent }: { cluster: Cluster; onSent: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState(() => new Set(cluster.tickets.map((t) => t.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const makeDraft = async () => {
    setBusy(true); setError("");
    try {
      const d = await api<Draft>("/draft", { ticket_ids: cluster.tickets.map((t) => t.id) });
      setDraft(d); setText(d.reply_text);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const send = async () => {
    if (!window.confirm(`Send this reply to ${chosen.size} customers? Each gets their own email.`)) return;
    setBusy(true); setError("");
    try {
      const r = await api<{ sent: number; skipped: number; results: { delivery: string }[] }>("/send", {
        ticket_ids: [...chosen], reply_text: text, original_text: draft!.reply_text, source_ids: draft!.sources.map((s) => s.id),
      });
      const emailed = r.results.filter((x) => x.delivery === "sent").length;
      setDone(`Done: ${r.sent} ${r.sent === 1 ? "ticket" : "tickets"} answered, ${emailed} emailed${emailed < r.sent ? " (email isn't set up or failed for the rest, so those were recorded only)" : ""}.`);
      onSent();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  if (done) return <li role="status" className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">{done}</li>;
  return (
    <li className="rounded-3xl border border-border bg-card p-5 text-sm shadow-[0_22px_40px_-30px_rgba(40,35,25,.3)]">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted"><Layers className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{cluster.label}</p>
          <p className="text-xs text-muted-foreground">{cluster.size} similar open tickets</p>
        </div>
        {!draft && <Button disabled={busy} onClick={makeDraft}>{busy ? "Drafting…" : "Draft one reply"}</Button>}
      </div>

      {!draft && (
        <ul className="mt-3 space-y-1 text-muted-foreground">
          {cluster.tickets.slice(0, 3).map((t) => <li key={t.id} className="truncate">{t.customer}: {t.body}</li>)}
        </ul>
      )}

      {draft && (
        <div className="mt-4">
          <label htmlFor={`bulk-${cluster.id}`} className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">Reply (edit it if you like)</label>
          <textarea id={`bulk-${cluster.id}`} value={text} onChange={(e) => setText(e.target.value)} rows={9} maxLength={5000}
            className="w-full resize-y rounded-xl border border-input bg-background p-3 leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          {!text.includes("{name}") && (
            <p role="note" className="mt-2 rounded-xl bg-amber-100 px-3 py-2 text-amber-900">This text has no {"{name}"}, so every customer gets the same greeting.</p>
          )}
          {draft.unsourced ? (
            <p role="note" className="mt-2 rounded-xl bg-amber-100 px-3 py-2 text-amber-900">No knowledge-base article backs this reply. Check the facts yourself.</p>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Based on: {draft.sources.map((s) => s.title).join(", ")}</p>
          )}

          <fieldset className="mt-4">
            <legend className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Send to</legend>
            <ul className="mt-2 space-y-1">
              {cluster.tickets.map((t) => (
                <li key={t.id}>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={chosen.has(t.id)}
                      onChange={() => setChosen((s) => { const n = new Set(s); n.has(t.id) ? n.delete(t.id) : n.add(t.id); return n; })} />
                    <span><b className="font-medium">{t.customer}</b> <span className="text-muted-foreground">{t.body}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          <div className="mt-4 flex gap-2">
            <Button disabled={busy || chosen.size < 2 || !text.trim()} onClick={send}>{busy ? "Sending…" : `Approve and send to ${chosen.size}`}</Button>
            <Button variant="outline" disabled={busy} onClick={() => setDraft(null)}>Cancel</Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    </li>
  );
}
