import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, Check, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/Seo";
import { LearningPanel } from "@/components/LearningPanel";
import { AutonomyPanel } from "@/components/AutonomyPanel";
import { authEnabled, authHeaders, useSession } from "@/lib/auth";
import { cn } from "@/lib/utils";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Entry = {
  id: string; decision: "approve" | "edit" | "reject"; action: string; by: string;
  ticket_id: string | null; ticket_subject: string | null; text: string; edited_text: string | null; created_at: string;
};
const WHAT: Record<string, string> = { draft_reply: "a reply", create_followup: "a follow-up" };

export default function Activity() {
  const { session, loading } = useSession();
  if (authEnabled && loading) return <div className="min-h-dvh bg-background" />;
  if (authEnabled && !session) return <Navigate to="/login" replace />;
  return <Log />;
}

function Log() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    authHeaders()
      .then((headers) => fetch(`${API}/api/activity`, { headers }))
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((e: Entry[]) => { setEntries(e); setState("ready"); })
      .catch(() => setState("error"));
  }, []);

  const exportCsv = async () => {
    const r = await fetch(`${API}/api/activity/export`, { headers: await authHeaders() });
    if (!r.ok) return;
    const url = URL.createObjectURL(await r.blob());
    const link = Object.assign(document.createElement("a"), { href: url, download: "audit-log.csv" });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-dvh bg-background">
      <Seo title="Activity" path="/app/activity" />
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
          Every <span className="italic">decision,</span> on record
        </h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Who approved or rejected what the copilot proposed, and when. Nothing runs without an entry here.
        </p>

        <AutonomyPanel />
        <LearningPanel />

        <div className="mt-10 flex items-center justify-between">
          <h2 className="font-sans text-sm font-medium uppercase tracking-wider text-muted-foreground">Decisions</h2>
          <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> Export CSV</Button>
        </div>
        <ol className="mt-3 divide-y divide-border rounded-3xl border border-border bg-card">
          {state === "loading" && <li className="p-6 text-sm text-muted-foreground">Loading…</li>}
          {state === "error" && <li className="p-6 text-sm text-muted-foreground">Couldn’t load the activity. Is the API running?</li>}
          {state === "ready" && entries.length === 0 && (
            <li className="p-6 text-sm text-muted-foreground">No decisions yet. Approve or reject a proposed action and it will appear here.</li>
          )}
          {entries.map((e) => {
            const approved = e.decision !== "reject";
            const verb = { approve: "approved", edit: "edited and approved", reject: "rejected" }[e.decision];
            return (
              <li key={e.id} className="flex gap-4 px-5 py-4">
                <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                  approved ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800")}>
                  {approved ? <Check className="h-4 w-4" aria-label="Approved" /> : <X className="h-4 w-4" aria-label="Rejected" />}
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <p>
                    <b className="font-medium">{e.by}</b> {verb} {WHAT[e.action] ?? e.action}
                    {e.ticket_subject && <> for <span className="font-medium">“{e.ticket_subject}”</span></>}
                  </p>
                  {e.edited_text ? (
                    <>
                      <p className="mt-1 line-clamp-2 text-muted-foreground line-through decoration-muted-foreground/40">{e.text}</p>
                      <p className="mt-1 line-clamp-3">{e.edited_text}</p>
                    </>
                  ) : e.text && <p className="mt-1 line-clamp-2 text-muted-foreground">{e.text}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString()}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </main>
    </div>
  );
}
