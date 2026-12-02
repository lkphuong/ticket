import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const DEFAULT_API_URL = "http://localhost:3001"; //"https://ticket.karaokeicool.com.vn:2053";

// process.env does not contain values from .env files, so they are loaded explicitly for the dev proxy
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), tailwindcss()],
    resolve: { dedupe: ["react", "react-dom"] },
    server: {
      proxy: {
        "/api": {
          target: env.VITE_API_URL || DEFAULT_API_URL,
          changeOrigin: true,
        },
      },
    },
  };
});
