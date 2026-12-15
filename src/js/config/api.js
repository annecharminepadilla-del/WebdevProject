export const API_BASE_URL = "http://localhost:3000";

const isLocalHost =
  typeof location !== "undefined" &&
  (location.hostname === "localhost" || location.hostname === "127.0.0.1");

// Update the production URL after running `npx wrangler deploy` in cloudflare-worker/
export const CHATBOT_API_URL = isLocalHost
  ? "http://localhost:8787"
  : "https://trendora-ai-worker.YOUR-SUBDOMAIN.workers.dev";
