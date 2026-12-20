import { Loader2, Check } from "lucide-react";
import type { ToolCall } from "@/lib/useChatStream";

const LABELS: Record<string, string> = {
  get_ticket: "Read the ticket",
  get_customer: "Looked up the customer",
  search_knowledge: "Searched your knowledge base",
  draft_reply: "Drafted a reply",
  create_followup: "Drafted a follow-up",
};
const ACTIVE: Record<string, string> = {
  get_ticket: "Reading the ticket…",
  get_customer: "Looking up the customer…",
  search_knowledge: "Searching your knowledge base…",
  draft_reply: "Drafting a reply…",
  create_followup: "Drafting a follow-up…",
};

/** One-line, human summary of what the tool found. Tool results arrive as JSON text blocks separated by '---'. */
function summarize(tool: ToolCall): string | null {
  if (!tool.done || !tool.output) return null;
  const items = tool.output.split("\n---\n").flatMap((t) => { try { return [JSON.parse(t)]; } catch { return []; } });
  if (tool.name === "get_ticket" && items[0]?.subject) return `“${items[0].subject}” · ${items[0].status}`;
  if (tool.name === "get_customer" && items[0]?.name) return [items[0].name, items[0].notes].filter(Boolean).join(" · ");
  if (tool.name === "search_knowledge")
    return items.length ? `${items.length} relevant ${items.length === 1 ? "article" : "articles"}: ${items.map((i) => i.title).join(", ")}` : "No matching articles";
  if (tool.name === "draft_reply") {
    const p = items[0]?.payload;
    return p?.delivery === "sent" ? `Emailed to ${p.to}` : "Recorded; not emailed";
  }
  if (tool.name === "create_followup") return "Recorded";
  return null;
}

export function ToolCallCard({ tool }: { tool: ToolCall }) {
  const summary = summarize(tool);
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm">
      <div className="flex items-center gap-2.5">
        {tool.done ? <Check className="h-4 w-4 shrink-0 text-emerald-600" /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
        <span className="font-medium">{(tool.done ? LABELS : ACTIVE)[tool.name] ?? tool.name}</span>
      </div>
      {summary && <p className="mt-1 pl-[26px] text-muted-foreground">{summary}</p>}
      {tool.done && (tool.args != null || tool.output) && (
        <details className="mt-2 pl-[26px] text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none hover:text-foreground">Technical details</summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-muted p-3">{JSON.stringify(tool.args, null, 2)}{"\n\n"}{tool.output}</pre>
        </details>
      )}
    </div>
  );
}
