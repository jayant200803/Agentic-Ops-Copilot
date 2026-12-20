import { cn } from "@/lib/utils";
import type { DecisionInput, Message } from "@/lib/useChatStream";

/** What happened to an approved reply, read from the draft_reply tool's result (null until it has run). */
function outcomeOf(msg: Message): string | null {
  const t = [...msg.tools].reverse().find((x) => x.name === "draft_reply" && x.done && x.output);
  if (!t) return msg.tools.some((x) => x.name === "create_followup" && x.done) ? "Approved and recorded." : null;
  try {
    const { delivery, to } = JSON.parse(t.output!).payload;
    if (delivery === "sent") return `Approved. Email sent to ${to}.`;
    if (delivery === "failed") return "Approved, but the email could not be sent. Check the mail settings.";
    if (delivery === "no_recipient") return "Approved, but this ticket has no customer email.";
    return "Approved and recorded. Email sending isn't set up yet, so nothing was emailed.";
  } catch { return null; }
}
import { ToolCallCard } from "./ToolCallCard";
import { ApprovalCard } from "./ApprovalCard";

export function MessageBubble({
  msg, streaming, onDecide,
}: {
  msg: Message;
  streaming: boolean;
  onDecide: (decisions: DecisionInput[]) => void;
}) {
  const isUser = msg.role === "user";
  return (
    <div className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("flex max-w-[85%] flex-col gap-2", isUser && "items-end")}>
        {msg.tools.length > 0 && (
          <div className="flex w-full flex-col gap-1.5">
            {msg.tools.map((t, i) => <ToolCallCard key={i} tool={t} />)}
          </div>
        )}
        {msg.text && (
          <div className={cn(
            "whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
            isUser ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
            {msg.text}
          </div>
        )}
        {msg.auto && (
          <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
            Approved automatically by a rule {msg.auto.enabled_by} turned on for “{msg.auto.titles[0]}”. See it in Activity, where you can turn the rule off.
          </p>
        )}
        {msg.approval && (
          <ApprovalCard approval={msg.approval} streaming={streaming} onDecide={onDecide} outcome={outcomeOf(msg)} />
        )}
      </div>
    </div>
  );
}
