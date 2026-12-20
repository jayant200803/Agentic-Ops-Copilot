import { useCallback, useEffect, useState } from "react";
import { Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authHeaders } from "@/lib/auth";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Edit = { decision_id: string; ticket_subject: string | null; by: string; original: string; edited: string };
type Group = { article_id: string; title: string; content: string; edits: Edit[] };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${API}/api/learning${path}`, {
    method: body ? "POST" : "GET",
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(await authHeaders()) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail ?? "Something went wrong.");
  return r.json();
}

/** Reviewers' corrections, grouped by the article they cited. Nothing is applied without a click. */
export function LearningPanel() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => call<{ articles: Group[] }>("").then((d) => setGroups(d.articles)).catch(() => setGroups([])), []);
  useEffect(() => { load(); }, [load]);

  const run = async (id: string, work: () => Promise<void>) => {
    setBusy(id); setError("");
    try { await work(); } catch (e) { setError((e as Error).message); }
    setBusy(null);
  };

  if (!groups?.length) return null;
  return (
    <section aria-labelledby="learn-title" className="mt-10">
      <h2 id="learn-title" className="flex items-center gap-2 font-sans text-sm font-medium uppercase tracking-wider text-muted-foreground">
        <Lightbulb className="h-4 w-4" /> Suggested improvements
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">You corrected AI drafts that relied on these articles. Review a suggested update, then apply it or dismiss it.</p>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

      <ul className="mt-4 space-y-3">
        {groups.map((g) => {
          const ids = g.edits.map((e) => e.decision_id);
          const open = draft?.id === g.article_id;
          return (
            <li key={g.article_id} className="rounded-3xl border border-border bg-card p-5 text-sm">
              <p className="font-medium">{g.title} <span className="font-normal text-muted-foreground">· corrected {g.edits.length} {g.edits.length === 1 ? "time" : "times"}</span></p>
              <details className="mt-2 text-muted-foreground">
                <summary className="cursor-pointer select-none hover:text-foreground">See the corrections</summary>
                <ul className="mt-2 space-y-3">
                  {g.edits.map((e) => (
                    <li key={e.decision_id} className="rounded-xl bg-muted p-3">
                      <p className="text-xs">{e.by}{e.ticket_subject && ` · “${e.ticket_subject}”`}</p>
                      <p className="mt-1 line-through decoration-muted-foreground/40">{e.original}</p>
                      <p className="mt-1 text-foreground">{e.edited}</p>
                    </li>
                  ))}
                </ul>
              </details>

              {open ? (
                <div className="mt-4">
                  <label htmlFor={`rev-${g.article_id}`} className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">Updated article (you can edit it)</label>
                  <textarea id={`rev-${g.article_id}`} value={draft.text} onChange={(e) => setDraft({ id: g.article_id, text: e.target.value })} rows={8} maxLength={5000}
                    className="w-full resize-y rounded-xl border border-input bg-background p-3 leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                  <div className="mt-3 flex gap-2">
                    <Button disabled={busy === g.article_id || !draft.text.trim()}
                      onClick={() => run(g.article_id, async () => { await call("/apply", { article_id: g.article_id, decision_ids: ids, content: draft.text }); setDraft(null); await load(); })}>
                      Apply to the article
                    </Button>
                    <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex gap-2">
                  <Button disabled={busy === g.article_id}
                    onClick={() => run(g.article_id, async () => { const r = await call<{ revised: string }>("/suggest", { article_id: g.article_id, decision_ids: ids }); setDraft({ id: g.article_id, text: r.revised }); })}>
                    {busy === g.article_id ? "Drafting…" : "Draft an update"}
                  </Button>
                  <Button variant="outline" disabled={busy === g.article_id}
                    onClick={() => run(g.article_id, async () => { await call("/dismiss", { decision_ids: ids }); await load(); })}>
                    Dismiss
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
