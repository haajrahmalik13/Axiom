import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// The FastAPI backend runs on :8000 (AXIOM_API overrides it). Requests to
// /api/* are forwarded there, so the browser sees one origin and no CORS
// setup is needed.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: loadEnv(mode, ".", "AXIOM_").AXIOM_API ?? "http://localhost:8000",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
}));
