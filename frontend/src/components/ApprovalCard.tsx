import { useState } from "react";
import { ShieldCheck, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Approval, DecisionInput } from "@/lib/useChatStream";

const TITLES: Record<string, string> = {
  draft_reply: "Send this reply to the customer",
  create_followup: "Create this follow-up task",
};
// The text the human is approving, per action. Everything else (ids, ...) is plumbing the reviewer can't change.
const BODY_KEY: Record<string, string> = { draft_reply: "reply_text", create_followup: "note" };

export function ApprovalCard({
  approval, streaming, onDecide, outcome,
}: {
  approval: Approval;
  outcome?: string | null;
  streaming: boolean;
  onDecide: (decisions: DecisionInput[]) => void;
}) {
  const original = approval.actions.map((a) => String(a.args?.[BODY_KEY[a.name]] ?? JSON.stringify(a.args, null, 2)));
  const [drafts, setDrafts] = useState(original);
  const resolved = approval.resolved;
  const edited = drafts.map((d, i) => d.trim() !== original[i].trim());
  const anyEdit = edited.some(Boolean);
  const empty = drafts.some((d) => !d.trim());

  const approve = () => onDecide(approval.actions.map((_, i): DecisionInput =>
    edited[i] ? { type: "edit", edited_text: drafts[i].trim() } : { type: "approve" }));
  const reject = () => onDecide(approval.actions.map((): DecisionInput => ({ type: "reject" })));

  return (
    <div className="rounded-3xl border border-amber-300/70 bg-amber-50 p-5 text-sm">
      <div className="mb-3 flex items-center gap-2 font-medium text-amber-800">
        <ShieldCheck className="h-4 w-4" />
        Needs your decision. Nothing is sent until you approve it.
      </div>

      {approval.actions.map((a, i) => (
        <div key={i} className="mb-4 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_hsl(var(--border))]">
          <label htmlFor={`draft-${i}`} className="mb-2 block font-medium">{TITLES[a.name] ?? a.name}</label>
          {resolved || !BODY_KEY[a.name] ? (
            <p className="whitespace-pre-wrap leading-relaxed text-foreground/90">{drafts[i]}</p>
          ) : (
            <>
              <textarea
                id={`draft-${i}`}
                value={drafts[i]}
                onChange={(e) => setDrafts(drafts.map((d, j) => (j === i ? e.target.value : d)))}
                rows={Math.min(14, Math.max(4, drafts[i].split("\n").length + 1))}
                maxLength={5000}
                className="w-full resize-y rounded-xl border border-input bg-background p-3 leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                {edited[i] ? "You edited this draft. Your version will be sent and the change is recorded." : "You can edit the text before approving."}
              </p>
            </>
          )}
          {a.name === "draft_reply" && (a.unsourced ? (
            <p role="note" className="mt-3 rounded-xl bg-amber-100 px-3 py-2 text-amber-900">
              No knowledge-base article backs this reply. Check the facts yourself before approving.
            </p>
          ) : (
            <div className="mt-3 text-xs">
              <p className="font-medium uppercase tracking-wider text-muted-foreground">Based on</p>
              <ul className="mt-1.5 space-y-1">
                {a.sources?.map((s) => (
                  <li key={s.id}>
                    <details className="rounded-lg bg-muted px-3 py-2">
                      <summary className="cursor-pointer select-none font-medium">{s.title}</summary>
                      <p className="mt-1.5 whitespace-pre-wrap text-muted-foreground">{s.snippet}</p>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}

      {resolved ? (
        <div className="text-sm font-medium text-muted-foreground">
          {resolved === "reject" ? "✕ Rejected. Nothing was sent." : `✓ ${outcome ?? "Approved. Working on it…"}`}
        </div>
      ) : (
        <div className="flex gap-2">
          <Button disabled={streaming || empty} onClick={approve}>
            <Check className="h-4 w-4" /> {anyEdit ? "Approve with edits" : "Approve"}
          </Button>
          <Button variant="outline" disabled={streaming} onClick={reject}>
            <X className="h-4 w-4" /> Reject
          </Button>
        </div>
      )}
    </div>
  );
}
