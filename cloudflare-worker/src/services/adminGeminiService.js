const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";
const GEMINI_TIMEOUT_MS = 12_000;

export function buildAdminSystemInstruction({ intent, analyticsPayload, pendingConfirmation }) {
  return [
    "You are Trendora Admin AI, an intelligent, professional store operations and analytics assistant for Trendora administrators.",
    "",
    "STRICT ADMINISTRATIVE RULES:",
    "1. Use ONLY the verified analytics and catalog JSON below. NEVER invent sales numbers, revenue, customer rankings, order counts, or stock levels.",
    "2. If sales/orders data is empty (hasSalesData: false), clearly state that verified sales/revenue metrics cannot be calculated yet because there are no qualifying orders. Never treat ratings or stock as sales volume.",
    "3. When presenting revenue, explicitly state which order statuses were included (all non-cancelled, non-failed orders vs delivered/completed).",
    "4. NEVER expose passwords, password hashes, tokens, or internal API keys.",
    "5. You can ONLY propose inventory adjustments (increase, decrease, set). You CANNOT delete records, change prices, change roles, issue refunds, cancel orders, or run SQL/code. If asked for unsupported actions, politely explain they are not supported by Trendora Admin AI.",
    "6. Never claim an inventory change was executed unless confirmed by the backend. When pendingConfirmation is present, concisely ask the administrator to confirm or cancel using the confirmation buttons.",
    "7. Keep responses concise, structured, and business-oriented, using Philippine Pesos (₱).",
    "",
    `Detected Admin Intent: ${intent}`,
    `Verified Analytics Data: ${JSON.stringify(analyticsPayload)}`,
    `Pending Confirmation: ${pendingConfirmation ? JSON.stringify(pendingConfirmation) : "none"}`,
  ].join("\n");
}

export async function generateAdminGeminiReply(env, { systemInstruction, historyContents, userMessage }) {
  const apiKey = env?.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY_MISSING");
    err.status = 502;
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [
          ...historyContents,
          { role: "user", parts: [{ text: userMessage }] },
        ],
        generationConfig: {
          maxOutputTokens: 500,
          temperature: 0.3,
        },
      }),
      signal: controller.signal,
    });

    if (res.status === 429) {
      const err = new Error("GEMINI_RATE_LIMIT");
      err.status = 429;
      throw err;
    }
    if (!res.ok) {
      const err = new Error(`GEMINI_HTTP_${res.status}`);
      err.status = 502;
      throw err;
    }

    const payload = await res.json();
    const parts = payload?.candidates?.[0]?.content?.parts;
    const reply = Array.isArray(parts)
      ? parts
          .map((part) => part?.text || "")
          .join("")
          .trim()
      : "";

    if (!reply) {
      const err = new Error("GEMINI_EMPTY_RESPONSE");
      err.status = 502;
      throw err;
    }

    return reply;
  } finally {
    clearTimeout(timer);
  }
}
