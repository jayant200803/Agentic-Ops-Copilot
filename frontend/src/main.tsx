import { ViteReactSSG } from "vite-react-ssg";
import { routes } from "@/App";
import "@/styles/globals.css";

// SSG for marketing routes, client hydration for the app route.
export const createRoot = ViteReactSSG({ routes });
