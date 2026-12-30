import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Always http://localhost:5173. The browser keeps saved pins separately
    // for each address (port included), so if this port is busy, stop with a
    // message rather than moving to another port where the pins seem missing.
    port: 5173,
    strictPort: true,
    // The API (server/index.ts)
    proxy: { "/api": "http://127.0.0.1:3001" },
  },
});
