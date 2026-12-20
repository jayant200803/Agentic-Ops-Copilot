import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export function ContactForm() {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      const r = await fetch(`${API}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setState(r.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  };

  const field = "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  if (state === "sent")
    return <p className="rounded-md border border-emerald-500/40 bg-emerald-500/5 p-4 text-sm text-emerald-600 dark:text-emerald-400">Thanks — your message was received.</p>;

  return (
    <form onSubmit={submit} className="space-y-3">
      <input required placeholder="Your name" className={field}
        value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input required type="email" placeholder="Email" className={field}
        value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <Textarea required placeholder="How can we help?" rows={4}
        value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
      <Button type="submit" disabled={state === "sending"} className="w-full">
        {state === "sending" ? "Sending…" : "Send message"}
      </Button>
      {state === "error" && <p className="text-sm text-red-500">Something went wrong. Please try again.</p>}
    </form>
  );
}
