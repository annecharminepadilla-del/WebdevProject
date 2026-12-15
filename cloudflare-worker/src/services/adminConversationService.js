export function toAdminGeminiHistory(history = []) {
  if (!Array.isArray(history) || !history.length) return [];
  return history.slice(-6).map((h) => ({
    role: h.role === "assistant" ? "model" : "user",
    parts: [{ text: h.text }],
  }));
}
