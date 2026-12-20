import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ShieldCheck, ScrollText, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/Seo";
import { authEnabled, signInWithGoogle, useSession } from "@/lib/auth";

const POINTS = [
  { icon: UserCheck, text: "You decide what gets sent: approve, edit or reject every draft." },
  { icon: ScrollText, text: "Every step is logged, so you can show exactly what happened." },
  { icon: ShieldCheck, text: "Your sign-in is verified on the server for every request." },
];

const GoogleG = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

export default function Login() {
  const { session, loading } = useSession();
  const [error, setError] = useState("");

  if (session) return <Navigate to="/app" replace />;

  const google = async () => {
    setError("");
    const { error: e } = await signInWithGoogle();
    if (e) setError("Google sign-in could not start. Please try again.");
  };

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.1fr_1fr]">
      <Seo title="Sign in" path="/login" />
      <aside className="hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <Link to="/" className="text-primary-foreground"><Logo /></Link>
        <div>
          <h1 className="max-w-md font-serif text-5xl font-medium leading-[1.05] tracking-[-0.03em]">
            Work every ticket with an assistant that <span className="italic">asks first.</span>
          </h1>
          <ul className="mt-10 space-y-4 text-primary-foreground/80">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-sm">
                <p.icon className="mt-0.5 h-4 w-4 shrink-0 text-[#d7f56a]" />
                {p.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-primary-foreground/50">© {new Date().getFullYear()} Agentic Ops Copilot</p>
      </aside>

      <main className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-10 inline-block lg:hidden"><Logo /></Link>
          <h2 className="font-serif text-4xl font-medium tracking-tight">
            Welcome <span className="italic">back</span>
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Sign in to investigate tickets and approve fixes.
          </p>

          {authEnabled ? (
            <Button variant="outline" className="mt-8 h-12 w-full" onClick={google} disabled={loading}>
              <GoogleG /> Continue with Google
            </Button>
          ) : (
            <div className="mt-8 rounded-2xl border border-border bg-card p-5 text-sm">
              <p className="font-medium">Sign-in isn't configured yet</p>
              <p className="mt-1.5 text-muted-foreground">
                Add <code className="rounded bg-muted px-1">VITE_SUPABASE_URL</code> and{" "}
                <code className="rounded bg-muted px-1">VITE_SUPABASE_ANON_KEY</code> to enable Google sign-in.
              </p>
              <Link to="/app" className="mt-4 block"><Button className="w-full">Continue in dev mode</Button></Link>
            </div>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}

          <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
            By continuing you agree to our <Link to="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
            We only read your name, email and photo from Google.
          </p>
        </div>
      </main>
    </div>
  );
}
