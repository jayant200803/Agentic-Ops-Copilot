import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/Seo";
import { authEnabled, authHeaders, useSession } from "@/lib/auth";
import { cn } from "@/lib/utils";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Result = { ticket_id: string | null; subject: string; outcome: string; sourced: boolean; correct: boolean | null; detail: string; seconds: number };
type Summary = {
  total: number; proposed_reply: number; sourced: number; with_ground_truth: number; matched_expected_article: number;
  no_action: number; followups: number; errors: number; needs_attention: number;
};
type Latest = { run: { id: string; status: "running" | "done" | "interrupted"; requested: number; started_by: string; created_at: string }; results: Result[]; summary: Summary } | null;

const OUTCOME: Record<string, string> = {
  proposed_reply: "Drafted a reply", proposed_followup: "Proposed a follow-up", no_action: "Proposed nothing", error: "Failed",
};

export default function Shadow() {
  const { session, loading } = useSession();
  if (authEnabled && loading) return <div className="min-h-dvh bg-background" />;
  if (authEnabled && !session) return <Navigate to="/login" replace />;
  return <Backtest />;
}

function Backtest() {
  const [latest, setLatest] = useState<Latest | undefined>(undefined);
  const [count, setCount] = useState(12);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/shadow/latest`, { headers: await authHeaders() });
      setLatest(r.ok ? await r.json() : null);
    } catch { setLatest(null); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const running = latest?.run.status === "running";
  useEffect(() => {                       // poll while a run is in progress
    if (!running) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [running, load]);

  const start = async () => {
    setStarting(true); setError("");
    const r = await fetch(`${API}/api/shadow`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ count }),
    });
    if (!r.ok) { const d = (await r.json().catch(() => ({}))).detail; setError(typeof d === "string" ? d : "Could not start the backtest."); }
    await load();
    setStarting(false);
  };

  const s = latest?.summary;
  return (
    <div className="min-h-dvh bg-background">
      <Seo title="Backtest" path="/app/shadow" />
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
          Try it on your tickets, <span className="italic">before you trust it</span>
        </h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Shadow mode lets the copilot work through a random sample of your open tickets without sending, approving or changing anything.
          You see what it would have done.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <label htmlFor="sample" className="text-sm font-medium">Sample size</label>
          <select id="sample" value={count} onChange={(e) => setCount(Number(e.target.value))} disabled={running}
            className="h-11 rounded-full border border-input bg-card px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {[6, 12, 24].map((n) => <option key={n} value={n}>{n} tickets</option>)}
          </select>
          <Button disabled={running || starting} onClick={start}>{running ? "Running…" : "Run backtest"}</Button>
          <span className="text-xs text-muted-foreground">About 20 seconds per ticket.</span>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

        {latest === undefined && <p className="mt-10 text-sm text-muted-foreground">Loading…</p>}
        {latest === null && <p className="mt-10 rounded-3xl border border-border bg-card p-6 text-sm text-muted-foreground">No backtest yet. Run one to see how the copilot handles your tickets.</p>}

        {latest && s && (
          <section className="mt-10" aria-live="polite">
            <p className="text-sm text-muted-foreground">
              {running
                ? `Working: ${s.total} of ${latest.run.requested} tickets done.`
                : latest.run.status === "interrupted"
                  ? `Stopped early. ${s.total} of ${latest.run.requested} tickets were done; the results below are partial.`
                  : `Finished ${s.total} tickets, started by ${latest.run.started_by} on ${new Date(latest.run.created_at).toLocaleString()}.`}
            </p>
            {running && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-[width]" style={{ width: `${(s.total / latest.run.requested) * 100}%` }} /></div>}

            <dl className="mt-6 grid gap-3 sm:grid-cols-2">
              <Stat value={`${s.proposed_reply} of ${s.total}`} label="Drafted a reply" note="The copilot proposed a customer reply, instead of stopping or only proposing a follow-up note." />
              <Stat value={`${s.sourced} of ${s.proposed_reply}`} label="Replies that cite a real article" note="The reply named a knowledge-base article that the search actually returned. Invented citations don't count." />
              {s.with_ground_truth > 0 && (
                <Stat value={`${s.matched_expected_article} of ${s.with_ground_truth}`} label="Used the expected article" note="Only the demo tickets have a known right answer (their subject names the article that should be used). Your own tickets are not scored for correctness." />
              )}
              <Stat value={`${s.needs_attention} of ${s.total}`} label="Need a person's attention" note="No reply drafted, no real source cited, or the run failed. These would always come to you." tone={s.needs_attention ? "warn" : undefined} />
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">This is a small random sample: a quick smoke test, not a guarantee of how it will do on every ticket.</p>

            <h2 className="mt-10 font-sans text-sm font-medium uppercase tracking-wider text-muted-foreground">Ticket by ticket</h2>
            <ul className="mt-3 divide-y divide-border rounded-3xl border border-border bg-card">
              {latest.results.map((r, i) => (
                <li key={i} className="flex items-start gap-3 px-5 py-3.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.subject}</p>
                    <p className="text-muted-foreground">{OUTCOME[r.outcome]}{r.detail && ` · ${r.detail}`}</p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                    r.correct === true ? "bg-emerald-100 text-emerald-800" : r.correct === false ? "bg-red-100 text-red-800" : "bg-muted text-muted-foreground")}>
                    {r.correct === true ? "Expected article" : r.correct === false ? "Different article" : "Not scored"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

function Stat({ value, label, note, tone }: { value: string; label: string; note: string; tone?: "warn" }) {
  return (
    <div className={cn("rounded-3xl border p-5", tone === "warn" ? "border-amber-300/70 bg-amber-50" : "border-border bg-card")}>
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="mt-1 font-serif text-4xl font-medium tracking-tight">{value}</dd>
      <dd className="mt-2 text-xs leading-relaxed text-muted-foreground">{note}</dd>
    </div>
  );
}
