import { useCallback, useEffect, useState } from "react";
import { Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authHeaders } from "@/lib/auth";
import { cn } from "@/lib/utils";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Item = { action: string; article_id: string; title: string; streak: number; total: number; enabled: boolean; enabled_by: string | null; eligible: boolean };
const WHAT: Record<string, string> = { draft_reply: "Replies" };

/** Earned autonomy: a kind of reply you have approved many times in a row can skip the click, if you choose. */
export function AutonomyPanel() {
  const [data, setData] = useState<{ min_streak: number; items: Item[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/autonomy`, { headers: await authHeaders() });
      setData(r.ok ? await r.json() : { min_streak: 5, items: [] });
    } catch { setData({ min_streak: 5, items: [] }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (i: Item, enabled: boolean) => {
    setBusy(i.article_id); setError("");
    const r = await fetch(`${API}/api/autonomy`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ action: i.action, article_id: i.article_id, enabled }),
    });
    if (!r.ok) setError((await r.json().catch(() => ({}))).detail ?? "Could not change this rule.");
    await load();
    setBusy(null);
  };

  const items = data?.items.filter((i) => i.action in WHAT) ?? [];
  if (!items.length) return null;
  return (
    <section aria-labelledby="auto-title" className="mt-10">
      <h2 id="auto-title" className="flex items-center gap-2 font-sans text-sm font-medium uppercase tracking-wider text-muted-foreground">
        <Gauge className="h-4 w-4" /> Earned autonomy
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Rules are off by default. After {data!.min_streak} approvals in a row with no edits, you can let that kind of reply
        go out without a click. Replies that cite no article, or that you edit or reject, always come back to you. Every automatic
        decision is logged below.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <ul className="mt-4 divide-y divide-border rounded-3xl border border-border bg-card">
        {items.map((i) => (
          <li key={`${i.action}-${i.article_id}`} className="flex items-center gap-4 px-5 py-4 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{WHAT[i.action]} based on “{i.title}”</p>
              <p className="text-xs text-muted-foreground">
                {i.streak} clean {i.streak === 1 ? "approval" : "approvals"} in a row · {i.total} decisions
                {i.enabled && i.enabled_by && ` · turned on by ${i.enabled_by}`}
              </p>
            </div>
            <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
              i.enabled ? "bg-emerald-100 text-emerald-800" : i.eligible ? "bg-amber-100 text-amber-800" : "bg-muted text-muted-foreground")}>
              {i.enabled ? "Automatic" : i.eligible ? "Ready" : `${Math.max(0, data!.min_streak - i.streak)} to go`}
            </span>
            {i.enabled ? (
              <Button variant="outline" disabled={busy === i.article_id} onClick={() => toggle(i, false)}>Turn off</Button>
            ) : (
              <Button disabled={!i.eligible || busy === i.article_id} onClick={() => toggle(i, true)}>Turn on</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
