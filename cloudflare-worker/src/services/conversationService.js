const CONTEXT_STOP_WORDS = new Set([
  "the", "for", "and", "with", "what", "are", "show", "me", "products", "product",
  "under", "below", "recommend", "suggest", "find", "help", "compare", "available",
  "stock", "sale", "latest", "do", "you", "have", "sell", "is", "this", "that",
  "item", "items", "can", "please", "any", "from", "something", "good", "cheapest",
  "which", "one", "there", "trendora",
]);

/**
 * Extracts topic tokens from recent user messages so follow-up questions
 * ("Which one is cheapest?", "Is that available?") resolve against live catalog data
 * without trusting previous assistant claims as authoritative facts.
 */
export function extractConversationTokens(history = [], currentMessage = "") {
  const isFollowUp = /\b(it|that|this|those|them|one|cheapest|available|price|stock)\b/i.test(
    currentMessage
  );
  if (!isFollowUp || !Array.isArray(history) || !history.length) return [];

  const userMessages = history.filter((h) => h.role === "user").slice(-3);
  const tokens = [];
  for (const msg of userMessages) {
    const words = String(msg.text || "")
      .toLowerCase()
      .replace(/[^\w\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !CONTEXT_STOP_WORDS.has(w));
    tokens.push(...words);
  }
  return [...new Set(tokens)];
}

export function toGeminiHistory(history = []) {
  if (!Array.isArray(history) || !history.length) return [];
  return history.slice(-6).map((h) => ({
    role: h.role === "assistant" ? "model" : "user",
    parts: [{ text: h.text }],
  }));
}
