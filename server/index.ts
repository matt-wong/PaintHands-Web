import { serve } from "@hono/node-server";
import { app } from "./app";

// 127.0.0.1 means only this computer can reach it
serve({ fetch: app.fetch, port: 3001, hostname: "127.0.0.1" });
