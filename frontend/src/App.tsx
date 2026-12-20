import type { RouteRecord } from "vite-react-ssg";
import { ClientOnly } from "vite-react-ssg";
import Landing from "@/marketing/Landing";
import Privacy from "@/marketing/Privacy";
import NotFound from "@/marketing/NotFound";
import ChatApp from "@/app/ChatApp";
import Login from "@/app/Login";
import Knowledge from "@/app/Knowledge";
import Activity from "@/app/Activity";
import Patterns from "@/app/Patterns";
import Shadow from "@/app/Shadow";

export const routes: RouteRecord[] = [
  { path: "/", element: <Landing />, entry: "src/marketing/Landing.tsx" },
  { path: "/privacy", element: <Privacy />, entry: "src/marketing/Privacy.tsx" },
  // The app is interactive + auth'd — render it in the browser only (no SSG).
  { path: "/app", element: <ClientOnly>{() => <ChatApp />}</ClientOnly>, entry: "src/app/ChatApp.tsx" },
  { path: "/app/knowledge", element: <ClientOnly>{() => <Knowledge />}</ClientOnly>, entry: "src/app/Knowledge.tsx" },
  { path: "/app/activity", element: <ClientOnly>{() => <Activity />}</ClientOnly>, entry: "src/app/Activity.tsx" },
  { path: "/app/patterns", element: <ClientOnly>{() => <Patterns />}</ClientOnly>, entry: "src/app/Patterns.tsx" },
  { path: "/app/shadow", element: <ClientOnly>{() => <Shadow />}</ClientOnly>, entry: "src/app/Shadow.tsx" },
  { path: "/login", element: <ClientOnly>{() => <Login />}</ClientOnly>, entry: "src/app/Login.tsx" },
  { path: "/404", element: <NotFound />, entry: "src/marketing/NotFound.tsx" },
  { path: "*", element: <NotFound />, entry: "src/marketing/NotFound.tsx" },
];
