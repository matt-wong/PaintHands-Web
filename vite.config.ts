import { defineConfig } from "vitest/config";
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
  test: {
    globalSetup: "./server/testSetup.ts",
    env: {
      DATABASE_URL:
        "postgres://painthands_app:painthands_app_local@127.0.0.1:5432/painthands_test",
      BETTER_AUTH_URL: "http://localhost:5173",
      BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only",
      GOOGLE_CLIENT_ID: "test",
      GOOGLE_CLIENT_SECRET: "test",
      UNSPLASH_ACCESS_KEY: "test",
      PIXABAY_API_KEY: "test",
    },
  },
});
