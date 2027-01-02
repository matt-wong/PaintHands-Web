import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Always http://localhost:5173, the address Google sends people back to. If
    // this port is busy, stop with a message rather than moving to another.
    port: 5173,
    strictPort: true,
    // The API (server/index.ts)
    proxy: { "/api": "http://127.0.0.1:3001" },
  },
});
