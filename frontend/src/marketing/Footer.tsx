import { Link } from "react-router-dom";

export function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center">
        <span>© {new Date().getFullYear()} Agentic Ops Copilot</span>
        <nav className="flex gap-4 sm:ml-auto">
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/app" className="hover:text-foreground">Sign in</Link>
        </nav>
      </div>
    </footer>
  );
}
