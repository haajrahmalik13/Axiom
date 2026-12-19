import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

// The FastAPI backend runs on :8000 (AXIOM_API overrides it). Requests to
// /api/* are forwarded there, so the browser sees one origin and no CORS
// setup is needed.
//
// `npm run dev:phone` serves over HTTPS on your local network, so a phone on
// the same Wi-Fi can try Walk with camera (camera and motion sensors only
// work on secure pages). The certificate is self-signed: the phone shows a
// warning once. Nothing is put on the internet.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "AXIOM_");
  const phone = env.AXIOM_PHONE === "1";
  return {
    plugins: [react(), ...(phone ? [basicSsl()] : [])],
    // Tesseract requests <langPath>/eng.traineddata.gz by its exact name.
    build: {
      rolldownOptions: {
        output: {
          assetFileNames: asset => asset.names.includes("eng.traineddata.gz")
            ? "assets/[hash]/eng.traineddata.gz" : "assets/[name]-[hash][extname]",
        },
      },
    },
    server: {
      port: 5173,
      host: phone ? true : undefined,
      proxy: {
        "/api": {
          target: env.AXIOM_API ?? "http://localhost:8000",
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  };
});
