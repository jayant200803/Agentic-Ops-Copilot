import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowUp, Square, Plus, LogOut, BookOpen, Search, ShieldCheck, FilePlus, History, Layers, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/Logo";
import { MessageBubble } from "@/components/MessageBubble";
import { NewTicketDialog } from "@/components/NewTicketDialog";
import { Seo } from "@/components/Seo";
import { authEnabled, signOut, useSession } from "@/lib/auth";
import { useChatStream } from "@/lib/useChatStream";
import { useTickets, type Ticket } from "@/lib/useTickets";
import { cn } from "@/lib/utils";

const investigate = (t: Ticket) => `Investigate ticket ${t.id} and propose a fix.`;

const STATUS_STYLE: Record<string, string> = {
  open: "bg-amber-100 text-amber-800",
  pending: "bg-sky-100 text-sky-800",
  resolved: "bg-emerald-100 text-emerald-800",
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function ChatApp() {
  const { session, loading } = useSession();
  if (authEnabled && loading) return <div className="min-h-dvh bg-background" />;
  if (authEnabled && !session) return <Navigate to="/login" replace />;
  return <Workspace session={session} />;
}

function Workspace({ session }: { session: ReturnType<typeof useSession>["session"] }) {
  const { messages, streaming, send, decide, stop, reset } = useChatStream();
  const { tickets, state, reload } = useTickets();
  const [input, setInput] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  useEffect(() => { if (!streaming) reload(); }, [streaming, reload]);   // a finished run may have changed a ticket's status

  const shown = tickets.filter((t) => `${t.subject} ${t.customer}`.toLowerCase().includes(filter.trim().toLowerCase()));

  const run = (text: string) => {
    if (!text.trim() || streaming) return;
    send(text.trim());
    setInput("");
  };
  const openTicket = (t: Ticket) => { setActiveId(t.id); run(investigate(t)); };
  const newChat = () => { reset(); setActiveId(null); setInput(""); };

  const meta = session?.user.user_metadata ?? {};
  const email = session?.user.email ?? "dev@localhost";
  const name: string = meta.full_name ?? meta.name ?? email.split("@")[0];
  const firstName = name.split(" ")[0];

  const suggestions = [
    tickets[0] && { icon: Search, title: "Investigate a ticket", body: `“${tickets[0].subject}” — read the history, check policy, propose a fix.`, run: () => openTicket(tickets[0]) },
    { icon: BookOpen, title: "Ask about policy", body: "What is our refund policy for duplicate charges?", run: () => run("What is our refund policy for duplicate charges?") },
    tickets[1] && { icon: ShieldCheck, title: "Check status only", body: `Status of “${tickets[1].subject}” — no action taken.`, run: () => run(`What is the status of ticket ${tickets[1].id}? Do not take any action.`) },
  ].filter(Boolean) as { icon: typeof Search; title: string; body: string; run: () => void }[];

  return (
    <div className="flex h-dvh bg-background">
      <Seo title="Workspace" path="/app" />
      <NewTicketDialog
        open={adding}
        onClose={() => setAdding(false)}
        onChanged={async (created) => { await reload(); if (created) setActiveId(created.id); }}
      />

      {/* Ticket queue */}
      <aside className="hidden w-80 shrink-0 flex-col border-r border-border bg-card/60 md:flex">
        <div className="px-5 pb-4 pt-5">
          <Link to="/" aria-label="Home"><Logo /></Link>
        </div>
        <div className="px-4">
          <Button className="w-full" onClick={newChat}><Plus className="h-4 w-4" /> New investigation</Button>
          <Button variant="outline" className="mt-2 w-full" onClick={() => setAdding(true)}><FilePlus className="h-4 w-4" /> Add tickets</Button>
        </div>
        <div className="mt-6 flex items-center justify-between px-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <span>Ticket queue</span>
          {state === "ready" && <span>{tickets.length}</span>}
        </div>
        <div className="px-4 pt-2">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search tickets"
            aria-label="Search tickets"
            className="h-9 w-full rounded-full border border-input bg-background px-4 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <nav className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Ticket queue">
          {state === "loading" && [0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted" />)}
          {state === "error" && <p className="px-2 text-sm text-muted-foreground">Couldn’t load tickets. Is the API running?</p>}
          {state === "ready" && shown.length === 0 && <p className="px-2 text-sm text-muted-foreground">No tickets match.</p>}
          {shown.map((t) => (
            <button
              key={t.id}
              onClick={() => openTicket(t)}
              disabled={streaming}
              className={cn(
                "w-full rounded-2xl px-3 py-3 text-left transition-colors hover:bg-muted disabled:opacity-60",
                activeId === t.id && "bg-muted shadow-[inset_0_0_0_1px_hsl(var(--border))]"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium leading-snug">{t.subject}</span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize", STATUS_STYLE[t.status] ?? "bg-muted")}>{t.status}</span>
              </div>
              <span className="mt-1 block text-xs text-muted-foreground">{t.customer}</span>
            </button>
          ))}
        </nav>
        <div className="border-t border-border p-4">
          <Link to="/app/knowledge" className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">
            <BookOpen className="h-4 w-4" /> Knowledge base
          </Link>
          <Link to="/app/patterns" className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">
            <Layers className="h-4 w-4" /> Patterns
          </Link>
          <Link to="/app/shadow" className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">
            <FlaskConical className="h-4 w-4" /> Backtest
          </Link>
          <Link to="/app/activity" className="mb-3 flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">
            <History className="h-4 w-4" /> Activity
          </Link>
          <div className="flex items-center gap-3">
            {meta.avatar_url
              ? <img src={meta.avatar_url} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full" />
              : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground">{firstName[0]?.toUpperCase()}</span>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{email}</p>
            </div>
            {authEnabled && (
              <button onClick={() => signOut()} aria-label="Sign out" className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Conversation */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-4 py-3 md:hidden">
          <Link to="/" aria-label="Home"><Logo /></Link>
          <Button size="icon" variant="outline" onClick={newChat} aria-label="New investigation"><Plus className="h-4 w-4" /></Button>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
            {messages.length === 0 ? (
              <div className="pt-10 sm:pt-20">
                <h1 className="font-serif text-4xl font-medium tracking-[-0.03em] sm:text-5xl">
                  {greeting()}, <span className="italic">{firstName}.</span>
                </h1>
                <p className="mt-3 max-w-md text-muted-foreground">
                  Pick a ticket and I’ll investigate it, check policy and propose a fix. You stay in control of what gets sent.
                </p>
                <div className="mt-10 grid gap-3 sm:grid-cols-3">
                  {suggestions.map((s) => (
                    <button key={s.title} onClick={s.run} disabled={streaming}
                      className="group rounded-3xl border border-border bg-card p-5 text-left shadow-[0_22px_40px_-30px_rgba(40,35,25,.3)] transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_26px_44px_-28px_rgba(40,35,25,.4)]">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted"><s.icon className="h-4 w-4" /></span>
                      <span className="mt-4 block text-sm font-medium">{s.title}</span>
                      <span className="mt-1 block text-sm leading-snug text-muted-foreground">{s.body}</span>
                    </button>
                  ))}
                </div>
                <dl className="mt-12 grid grid-cols-3 gap-4 border-t border-border pt-6 text-sm">
                  {[["1", "I investigate", "Ticket, customer and policy."], ["2", "I propose", "A reply or follow-up."], ["3", "You decide", "Approve, edit or reject."]].map(([n, t, b]) => (
                    <div key={n}>
                      <dt className="font-serif text-2xl italic text-muted-foreground">{n}</dt>
                      <dd className="mt-1 font-medium">{t}</dd>
                      <dd className="text-muted-foreground">{b}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              messages.map((m, i) => <MessageBubble key={i} msg={m} streaming={streaming} onDecide={decide} />)
            )}
            <div ref={endRef} />
          </div>
        </main>

        <footer className="px-4 pb-5 pt-2">
          <div className="mx-auto flex max-w-2xl items-end gap-2 rounded-[1.75rem] border border-border bg-card p-2 focus-within:ring-2 focus-within:ring-ring shadow-[0_18px_40px_-26px_rgba(40,35,25,.35)]">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); run(input); } }}
              placeholder="Describe a ticket, or pick one from the queue"
              rows={1}
              aria-label="Message"
              className="border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
            {streaming ? (
              <Button variant="outline" size="icon" onClick={stop} aria-label="Stop"><Square className="h-4 w-4" /></Button>
            ) : (
              <Button size="icon" onClick={() => run(input)} aria-label="Send" disabled={!input.trim()}><ArrowUp className="h-4 w-4" /></Button>
            )}
          </div>
          <p className="mx-auto mt-2 max-w-2xl text-center text-xs text-muted-foreground">
            AI can make mistakes. Review proposed actions before approving. This demo uses a free AI plan: if it says it&rsquo;s busy, try again later.
          </p>
        </footer>
      </div>
    </div>
  );
}
