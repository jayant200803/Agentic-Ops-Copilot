import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Seo } from "@/components/Seo";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center">
      <Seo title="Page not found" path="/404" />
      <p className="text-5xl font-semibold tracking-tight">404</p>
      <p className="mt-3 text-muted-foreground">That page doesn’t exist.</p>
      <Link to="/" className="mt-6"><Button>Back to home</Button></Link>
    </div>
  );
}
