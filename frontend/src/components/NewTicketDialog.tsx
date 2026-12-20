import { useEffect, useRef, useState } from "react";
import { Download, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createTicket, importTicketsCsv, type ImportResult, type Ticket } from "@/lib/useTickets";
import { cn } from "@/lib/utils";

const TEMPLATE = "subject,body,customer_email,customer_name\nCannot log in,I get an error after entering my password,jane@example.com,Jane Doe\n";
const field = "h-11 w-full rounded-xl border border-input bg-background px-4 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const empty = { subject: "", body: "", customer_email: "", customer_name: "" };

export function NewTicketDialog({
  open, onClose, onChanged,
}: {
  open: boolean;
  onClose: () => void;
  onChanged: (created?: Ticket) => void;      // a ticket was created or imported: refresh the queue
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const csv = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"one" | "csv">("one");
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) { setForm(empty); setError(""); setResult(null); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const t = await createTicket(form);
      onChanged(t);
      onClose();
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(""); setResult(null);
    try {
      setResult(await importTicketsCsv(file));
      onChanged();
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`;

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => { if (e.target === dialog.current) onClose(); }}      // click on the backdrop
      aria-labelledby="new-ticket-title"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-border bg-card p-0 text-foreground shadow-[0_30px_80px_-30px_rgba(0,0,0,.45)] backdrop:bg-black/40"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between">
          <h2 id="new-ticket-title" className="font-serif text-3xl font-medium tracking-tight">Add <span className="italic">tickets</span></h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>

        <div role="tablist" className="mt-5 inline-flex rounded-full bg-muted p-1 text-sm font-medium">
          {([["one", "One ticket"], ["csv", "Import CSV"]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(""); }}
              className={cn("rounded-full px-4 py-1.5 transition-colors", tab === id ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {label}
            </button>
          ))}
        </div>

        {tab === "one" ? (
          <form onSubmit={submit} className="mt-6 space-y-3">
            <input required type="email" placeholder="Customer email" aria-label="Customer email" className={field}
              value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} />
            <input placeholder="Customer name (optional)" aria-label="Customer name" maxLength={120} className={field}
              value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
            <input required placeholder="Subject" aria-label="Subject" maxLength={200} className={field}
              value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            <Textarea required rows={5} placeholder="What does the customer need?" aria-label="Description" maxLength={5000}
              className="rounded-xl px-4" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Creating…" : "Create ticket"}</Button>
          </form>
        ) : (
          <div className="mt-6 space-y-4 text-sm">
            <p className="text-muted-foreground">
              A CSV with the columns <b className="text-foreground">subject</b>, <b className="text-foreground">body</b> and{" "}
              <b className="text-foreground">customer_email</b> (optional: <b className="text-foreground">customer_name</b>). Up to 1,000 rows, 2 MB.
            </p>
            <a href={templateHref} download="tickets-template.csv" className="inline-flex items-center gap-1.5 font-medium underline underline-offset-2">
              <Download className="h-4 w-4" /> Download a template
            </a>
            <button type="button" disabled={busy} onClick={() => csv.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-input px-6 py-8 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
              <UploadCloud className="h-6 w-6 text-muted-foreground" />
              <span className="font-medium">{busy ? "Importing…" : "Choose a CSV file"}</span>
            </button>
            <input ref={csv} type="file" accept=".csv,text/csv" hidden onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
            {result && (
              <div role="status" className="rounded-2xl bg-muted p-4">
                <p className="font-medium">Imported {result.imported} {result.imported === 1 ? "ticket" : "tickets"}{result.skipped > 0 && `, skipped ${result.skipped}`}.</p>
                {result.errors.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted-foreground">
                    {result.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      </div>
    </dialog>
  );
}
