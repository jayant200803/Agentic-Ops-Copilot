import { useCallback, useEffect, useState } from "react";
import { authHeaders } from "@/lib/auth";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export type KnowledgeDoc = { id: string; title: string; source: string | null; chunks: number; created_at: string };

async function errorMessage(r: Response, fallback: string) {
  try { return (await r.json()).detail ?? fallback; } catch { return fallback; }
}

export function useKnowledge() {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/knowledge`, { headers: await authHeaders() });
      if (!r.ok) throw new Error();
      setDocs(await r.json());
      setState("ready");
    } catch { setState("error"); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const upload = useCallback(async (files: File[]) => {
    setBusy(true); setError("");
    for (const file of files) {
      const body = new FormData();             // no Content-Type header: the browser adds the multipart boundary
      body.append("file", file);
      try {
        const r = await fetch(`${API}/api/knowledge`, { method: "POST", headers: await authHeaders(), body });
        if (!r.ok) setError(`${file.name}: ${await errorMessage(r, "Upload failed.")}`);
      } catch { setError(`${file.name}: could not reach the server.`); }
    }
    await load();
    setBusy(false);
  }, [load]);

  const remove = useCallback(async (id: string) => {
    setError("");
    const r = await fetch(`${API}/api/knowledge/${id}`, { method: "DELETE", headers: await authHeaders() });
    if (!r.ok) setError(await errorMessage(r, "Could not delete the document."));
    await load();
  }, [load]);

  return { docs, state, busy, error, upload, remove };
}
