import { useCallback, useEffect, useState } from "react";
import { authHeaders } from "@/lib/auth";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export type Ticket = { id: string; subject: string; status: string; customer: string; created_at: string };
export type NewTicket = { subject: string; body: string; customer_email: string; customer_name: string };
export type ImportResult = { imported: number; skipped: number; errors: { row: number; message: string }[] };

/** The API's error text, or a fallback. FastAPI sends {detail: string} (or a list for field validation errors). */
async function failure(r: Response, fallback: string): Promise<Error> {
  try {
    const { detail } = await r.json();
    if (typeof detail === "string") return new Error(detail);
    if (Array.isArray(detail)) return new Error("Please check the highlighted fields: " + detail.map((d) => d.loc?.slice(-1)[0]).join(", "));
  } catch { /* not JSON */ }
  return new Error(fallback);
}

export async function createTicket(t: NewTicket): Promise<Ticket> {
  const r = await fetch(`${API}/api/tickets`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify(t),
  });
  if (!r.ok) throw await failure(r, "Could not create the ticket.");
  return r.json();
}

export async function importTicketsCsv(file: File): Promise<ImportResult> {
  const body = new FormData();                 // no Content-Type header: the browser adds the multipart boundary
  body.append("file", file);
  const r = await fetch(`${API}/api/tickets/import`, { method: "POST", headers: await authHeaders(), body });
  if (!r.ok) throw await failure(r, "Import failed.");
  return r.json();
}

export function useTickets() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const reload = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/tickets`, { headers: await authHeaders() });
      if (!r.ok) throw new Error();
      setTickets(await r.json());
      setState("ready");
    } catch { setState("error"); }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return { tickets, state, reload };
}
