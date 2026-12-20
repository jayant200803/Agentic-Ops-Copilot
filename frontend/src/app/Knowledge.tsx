import { useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, FileText, Trash2, UploadCloud } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/Seo";
import { authEnabled, useSession } from "@/lib/auth";
import { useKnowledge } from "@/lib/useKnowledge";
import { cn } from "@/lib/utils";

const ACCEPT = ".pdf,.docx,.txt,.md";

export default function Knowledge() {
  const { session, loading } = useSession();
  if (authEnabled && loading) return <div className="min-h-dvh bg-background" />;
  if (authEnabled && !session) return <Navigate to="/login" replace />;
  return <Library />;
}

function Library() {
  const { docs, state, busy, error, upload, remove } = useKnowledge();
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pick = (files: FileList | null) => { if (files?.length) upload(Array.from(files)); };

  return (
    <div className="min-h-dvh bg-background">
      <Seo title="Knowledge base" path="/app/knowledge" />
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
          Your <span className="italic">knowledge base</span>
        </h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Upload your policies, help articles and playbooks. The copilot searches them by meaning and bases its answers on what they say.
        </p>

        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
          disabled={busy}
          className={cn(
            "mt-10 flex w-full flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-input bg-card px-6 py-12 text-center transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
            over && "border-foreground bg-muted"
          )}
        >
          <UploadCloud className="h-7 w-7 text-muted-foreground" />
          <span className="font-medium">{busy ? "Reading and indexing…" : "Drop files here, or click to choose"}</span>
          <span className="text-sm text-muted-foreground">PDF, Word, text or Markdown · up to 10 MB each</span>
        </button>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

        <div className="mt-12 flex items-baseline justify-between">
          <h2 className="font-sans text-sm font-medium uppercase tracking-wider text-muted-foreground">Documents</h2>
          {state === "ready" && <span className="text-sm text-muted-foreground">{docs.length}</span>}
        </div>
        <ul className="mt-3 divide-y divide-border rounded-3xl border border-border bg-card">
          {state === "loading" && <li className="p-6 text-sm text-muted-foreground">Loading…</li>}
          {state === "error" && <li className="p-6 text-sm text-muted-foreground">Couldn’t load documents. Is the API running?</li>}
          {state === "ready" && docs.length === 0 && <li className="p-6 text-sm text-muted-foreground">Nothing here yet. Upload your first document above.</li>}
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-4 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted"><FileText className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{d.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {d.chunks} {d.chunks === 1 ? "section" : "sections"} · added {new Date(d.created_at).toLocaleDateString()}
                </p>
              </div>
              <button
                onClick={() => { if (window.confirm(`Delete “${d.title}”? The copilot will stop using it.`)) remove(d.id); }}
                aria-label={`Delete ${d.title}`}
                className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
