import { Seo } from "@/components/Seo";
import { Nav } from "./Nav";
import { Footer } from "./Footer";

export default function Privacy() {
  return (
    <div className="min-h-dvh bg-background">
      <Seo title="Privacy Policy" description="How Agentic Ops Copilot handles your data." path="/privacy" />
      <Nav />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated {new Date().getFullYear()}</p>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
          <section>
            <h2 className="text-base font-medium text-foreground">What we store</h2>
            <p className="mt-1.5">Account data via Supabase Auth, and the tickets, customers and policy documents you add. Secrets are kept server-side and are never sent to your browser.</p>
          </section>
          <section>
            <h2 className="text-base font-medium text-foreground">AI processing</h2>
            <p className="mt-1.5">Messages are processed by a language model to plan actions. No action that changes data is taken without your explicit approval.</p>
          </section>
          <section>
            <h2 className="text-base font-medium text-foreground">Tracing</h2>
            <p className="mt-1.5">When enabled, run metadata is sent to Langfuse for debugging and quality measurement. Sensitive customer identifiers are minimized.</p>
          </section>
          <section>
            <h2 className="text-base font-medium text-foreground">Contact</h2>
            <p className="mt-1.5">Questions about your data? Reach out through the contact option in the app.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
