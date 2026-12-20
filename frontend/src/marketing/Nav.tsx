import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Analytics } from "@/components/Analytics";
import { Logo } from "@/components/Logo";

/** `sticky` is off on the landing page, so the film's own top bar is never covered while you scroll through it. */
export function Nav({ sticky = true }: { sticky?: boolean }) {
  return (
    <>
    <Analytics />
    <header className={sticky ? "sticky top-0 z-20 bg-background/80 backdrop-blur" : "relative z-20 bg-background"}>
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-4">
        <Link to="/" aria-label="Agentic Ops Copilot home"><Logo /></Link>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <div className="hidden items-center gap-1 rounded-full bg-card p-1 shadow-[inset_0_0_0_1px_hsl(var(--border))] sm:flex">
          <a href="#how" className="rounded-full px-4 py-1.5 font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">How it works</a>
          <a href="#features" className="rounded-full px-4 py-1.5 font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">Features</a>
          <a href="#faq" className="rounded-full px-4 py-1.5 font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">FAQ</a>
          <a href="/#contact" className="rounded-full px-4 py-1.5 font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">Contact</a>
          </div>
          <Link to="/app"><Button size="default">Get started</Button></Link>
        </div>
      </nav>
    </header>
    </>
  );
}
