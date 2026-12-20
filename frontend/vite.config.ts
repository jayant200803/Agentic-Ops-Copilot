import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// The `@` alias lets you import "@/components/ui/button" — the convention
// shadcn/ui generates against. Must match the paths in tsconfig.json.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
