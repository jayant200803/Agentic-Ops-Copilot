import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, Workflow, Search, Activity, Lock, Wrench, ArrowRight, FlaskConical, Gauge, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OrbitHero } from "@/components/ui/orbit-cards-hero";
import { ArrivalPalaceScroll } from "@/components/ui/arrival-palace-scroll";
import { Seo } from "@/components/Seo";
import { Nav } from "./Nav";
import { Footer } from "./Footer";
import { ContactForm } from "./sections/ContactForm";
import { SITE } from "@/lib/site";

const FAQ = [
  { q: "Is it a chatbot?", a: "No. It takes multi-step actions — reading tickets, checking policy, proposing fixes — not just answering questions." },
  { q: "Does it act on its own?", a: "Only if you allow it. By default every write action waits for your approval. After you have approved the same kind of reply many times in a row, you can choose to let that kind go through automatically. You can turn it off at any time, and every automatic decision is logged." },
  { q: "What is MCP?", a: "The Model Context Protocol — an open standard for giving AI tools. The same tool server works with any MCP client." },
  { q: "What does it cost to run?", a: "It's built entirely on free tiers: Groq, Supabase, Hugging Face Spaces, Vercel and Langfuse." },
];

const FEATURES = [
  { icon: Wrench, title: "Real actions via MCP", body: "Five tools on a standards-compliant MCP server: read tickets and customers, search policy, draft replies, create follow-ups." },
  { icon: ShieldCheck, title: "Human-in-the-loop", body: "The agent proposes; you approve, edit or reject. Nothing is sent until you decide, unless you have opted in to an auto-approve rule for that kind of reply." },
  { icon: Search, title: "Policy-grounded (RAG)", body: "Answers are grounded in your own policy docs via semantic search over pgvector. Every reply shows the articles it is based on, and a reply with no real source is flagged." },
  { icon: Workflow, title: "Stateful agent", body: "A LangGraph agent plans, calls tools in a loop, and carries state across every step of the investigation." },
  { icon: Activity, title: "Traced & evaluated", body: "Every run is traced in Langfuse; a task-resolution eval suite scores whether it resolved the ticket correctly." },
  { icon: FlaskConical, title: "Backtest before you trust it", body: "Shadow mode runs the copilot over a sample of your open tickets without sending anything, and reports what it would have done, with every number defined." },
  { icon: Gauge, title: "Earned autonomy", body: "After five clean approvals in a row, you can let one kind of reply skip the click. Rules are off by default, you control them, and every automatic decision is logged." },
  { icon: Lightbulb, title: "Learns from your edits", body: "When you correct a draft, the copilot suggests an update to the article it relied on. Nothing changes until you read it and click Apply." },
  { icon: Lock, title: "Secure by design", body: "Auth on every route, rate limiting, prompt-injection defense, least-privilege tools, server-side secrets." },
];

/** Small gold label above each headline. */
const Kicker = ({ children }: { children: string }) => (
  <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-primary">{children}</p>
);

const Headline = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <h2 className={`font-serif text-5xl leading-[1.02] tracking-[-0.01em] text-foreground sm:text-6xl lg:text-7xl ${className}`}>{children}</h2>
);

export default function Landing() {
  const navigate = useNavigate();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", name: SITE.name, url: SITE.url, description: SITE.description },
      { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({
        "@type": "Question", name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };

  return (
    <div className="min-h-dvh bg-background">
      <Seo title="Home" path="/" jsonLd={jsonLd} />
      <Nav sticky={false} />

      {/* Hero: the orbit hero is a fixed 1440px stage scaled to width, so phones keep the simple hero. */}
      <div className="hidden md:block">
        <OrbitHero
          titleLine1="The AI copilot"
          titleLine2="that runs support ops."
          subtitle={"Investigates tickets, checks policy and proposes a fix,\nthen waits for your decision."}
          primaryCta="Get started"
          primaryHref="/app"
          secondaryCta="How it works"
          secondaryHref="#how"
        />
      </div>
      <section className="mx-auto max-w-6xl px-6 py-20 text-center sm:py-28 md:hidden">
        <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" /> Does the work · you stay in control
        </div>
        <h1 className="mx-auto max-w-3xl text-balance text-5xl font-medium tracking-[-0.04em] sm:text-6xl">
          The AI copilot that does your support ops
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg text-muted-foreground">
          {SITE.description}
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link to="/app"><Button size="default" className="h-11 px-6">Get started <ArrowRight className="h-4 w-4" /></Button></Link>
          <a href="#how"><Button variant="outline" size="default" className="h-11 px-6">How it works</Button></a>
        </div>
      </section>

      {/* Scrolling down from the hero drives a film into the building: the camera only moves while you scroll. */}
      <div id="how">
        <ArrivalPalaceScroll onEnter={() => navigate("/app")} />
      </div>

      {/* The film hands over to the same near-black, and the rest of the page carries on in it. */}
      <div className="theme-dusk">
        <section id="features" className="mx-auto max-w-6xl px-6 pb-28 sm:pb-40">
          <div className="max-w-3xl">
            <Kicker>What&rsquo;s inside</Kicker>
            <Headline className="mt-7 text-balance">Built like a product, <span className="italic">not a demo</span></Headline>
          </div>
          <ul className="mt-20 grid gap-x-12 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="border-t border-border pt-7">
                <f.icon className="h-5 w-5 text-primary" aria-hidden />
                <h3 className="mt-6 font-serif text-3xl leading-tight text-foreground">{f.title}</h3>
                <p className="mt-3 max-w-[38ch] leading-relaxed text-muted-foreground">{f.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-6 pb-28 sm:pb-40">
          <div className="text-center">
            <Kicker>FAQ</Kicker>
            <Headline className="mt-7">Common <span className="italic">questions</span></Headline>
          </div>
          <div className="mt-16 divide-y divide-border border-y border-border">
            {FAQ.map((f) => (
              <div key={f.q} className="py-9">
                <h3 className="font-serif text-3xl leading-tight text-foreground">{f.q}</h3>
                <p className="mt-3 max-w-[60ch] leading-relaxed text-muted-foreground">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="contact" className="border-t border-border">
          <div className="mx-auto max-w-xl px-6 py-28">
            <div className="text-center">
              <Kicker>Contact</Kicker>
              <Headline className="mt-7">Get in <span className="italic">touch</span></Headline>
              <p className="mt-6 text-muted-foreground">Questions or a demo request? Send a message.</p>
            </div>
            <div className="mt-12"><ContactForm /></div>
          </div>
        </section>

        <Footer />
      </div>
    </div>
  );
}
