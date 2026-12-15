export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_BODY_BYTES = 16_384;
export const MAX_HISTORY_ITEMS = 6;
export const MAX_HISTORY_ITEM_LENGTH = 500;

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const rateLimitBuckets = new Map();

/**
 * Supports optional Cloudflare Rate Limiting binding (`env.RATE_LIMITER`) when configured,
 * with per-isolate sliding-window fallback for local development.
 */
export async function checkRateLimit(ip, env) {
  const key = ip || "unknown";

  if (env?.RATE_LIMITER && typeof env.RATE_LIMITER.limit === "function") {
    try {
      const outcome = await env.RATE_LIMITER.limit({ key });
      return Boolean(outcome?.success);
    } catch {
      // Fall back to local limiter if binding fails
    }
  }

  const now = Date.now();
  const entries = (rateLimitBuckets.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (entries.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitBuckets.set(key, entries);
    return false;
  }
  entries.push(now);
  rateLimitBuckets.set(key, entries);
  return true;
}

export function validateHistory(rawHistory) {
  if (rawHistory === undefined || rawHistory === null) {
    return { ok: true, history: [] };
  }
  if (!Array.isArray(rawHistory)) {
    return { ok: false, error: "Invalid conversation history format." };
  }

  const cleaned = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_ITEMS)) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Invalid conversation history entry." };
    }
    const role = item.role === "assistant" || item.role === "model" ? "assistant" : item.role === "user" ? "user" : null;
    const text = typeof item.text === "string" ? item.text.trim() : "";
    if (!role || !text) {
      return { ok: false, error: "Invalid conversation history role or message." };
    }
    cleaned.push({
      role,
      text: text.slice(0, MAX_HISTORY_ITEM_LENGTH),
    });
  }

  return { ok: true, history: cleaned };
}

export async function validateChatRequest(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { ok: false, status: 415, error: "Content-Type must be application/json." };
  }

  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body." };
  }

  if (rawBody.length > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: "Request body is too large." };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON payload." };
  }

  const message = typeof parsed?.message === "string" ? parsed.message.trim() : "";
  if (!message) {
    return { ok: false, status: 400, error: "Please enter a message." };
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
    };
  }

  const histCheck = validateHistory(parsed?.history);
  if (!histCheck.ok) {
    return { ok: false, status: 400, error: histCheck.error };
  }

  return { ok: true, message, history: histCheck.history };
}
