import { CHATBOT_API_URL } from "../config/api.js";
import { formatPrice, resolveAssetUrl } from "../utils/utils.js";
import { routes } from "../utils/routes.js";

const WELCOME_MESSAGE =
  "Hi! I'm Trendora AI. 👋 Looking for something? I can help you discover products, check availability, find deals, and recommend items from our store!";

const QUICK_QUESTIONS = [
  "What products are on sale?",
  "Show me available products.",
  "What products are out of stock?",
  "Recommend products under ₱2,000.",
  "What are the latest products?",
  "Help me find a product.",
];

const MAX_MESSAGE_LENGTH = 1000;

function ensureChatbotStylesheet() {
  if (typeof document === "undefined") return;
  const href = new URL("../../css/components/chatbot.css", import.meta.url).href;
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

function buildProductCardsEl(products = []) {
  if (!Array.isArray(products) || !products.length) return null;
  const wrap = document.createElement("div");
  wrap.className = "trendora-chat-products";

  for (const p of products) {
    const card = document.createElement("div");
    card.className = "trendora-chat-card";

    const img = document.createElement("img");
    img.src = resolveAssetUrl(p.image || "src/assets/images/headphones.png");
    img.alt = p.name || "Product";
    img.loading = "lazy";

    const body = document.createElement("div");
    body.className = "trendora-chat-card-body";

    const nameEl = document.createElement("p");
    nameEl.className = "trendora-chat-card-name";
    nameEl.textContent = p.name || "Unnamed product";

    const metaEl = document.createElement("div");
    metaEl.className = "trendora-chat-card-meta";
    metaEl.textContent = [p.brand, p.category].filter(Boolean).join(" · ");

    const priceEl = document.createElement("div");
    priceEl.className = "trendora-chat-card-price";
    const currSpan = document.createElement("span");
    currSpan.textContent = formatPrice(p.currentPrice);
    priceEl.appendChild(currSpan);

    if (p.hasDiscount && p.originalPrice) {
      const oldSpan = document.createElement("span");
      oldSpan.className = "trendora-chat-card-old";
      oldSpan.textContent = formatPrice(p.originalPrice);
      priceEl.appendChild(oldSpan);
    }

    const foot = document.createElement("div");
    foot.className = "trendora-chat-card-foot";

    const stockBadge = document.createElement("span");
    const isOut = p.availability === "out_of_stock";
    stockBadge.className = `trendora-chat-stock${isOut ? " is-out" : ""}`;
    stockBadge.textContent = isOut
      ? "Out of stock"
      : p.availability === "unverified"
      ? "Availability unverified"
      : p.stock <= 15
      ? `Only ${p.stock} left`
      : "In stock";

    const link = document.createElement("a");
    link.className = "trendora-chat-card-link";
    link.href = routes.product(p.id);
    link.textContent = "View Product";

    foot.append(stockBadge, link);
    body.append(nameEl, metaEl, priceEl, foot);
    card.append(img, body);
    wrap.appendChild(card);
  }

  return wrap;
}

export function initChatbot() {
  if (typeof document === "undefined") return;
  if (document.body.classList.contains("admin-body")) return;
  if (document.getElementById("trendora-chat-launcher")) return;

  ensureChatbotStylesheet();

  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.id = "trendora-chat-launcher";
  launcher.className = "trendora-chat-launcher";
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "trendora-chat-panel");
  launcher.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 8V4H8"/>
      <rect width="16" height="12" x="4" y="8" rx="2"/>
      <path d="M2 14h2"/>
      <path d="M20 14h2"/>
      <path d="M15 13v2"/>
      <path d="M9 13v2"/>
    </svg>
    <span>Trendora AI</span>
  `;

  const panel = document.createElement("section");
  panel.id = "trendora-chat-panel";
  panel.className = "trendora-chat-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Trendora AI Shopping Assistant");
  panel.hidden = true;

  panel.innerHTML = `
    <div class="trendora-chat-head">
      <div class="trendora-chat-title-wrap">
        <div class="trendora-chat-avatar" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 8V4H8"/>
            <rect width="16" height="12" x="4" y="8" rx="2"/>
            <path d="M15 13v2"/>
            <path d="M9 13v2"/>
          </svg>
        </div>
        <div>
          <h2 class="trendora-chat-title">Trendora AI</h2>
          <p class="trendora-chat-sub">Storefront shopping assistant</p>
        </div>
      </div>
      <button type="button" class="trendora-chat-close" id="trendora-chat-close" aria-label="Close chat">×</button>
    </div>

    <div class="trendora-chat-messages" id="trendora-chat-messages"></div>

    <form class="trendora-chat-form" id="trendora-chat-form" method="post" action="javascript:void(0)" novalidate>
      <textarea
        id="trendora-chat-input"
        class="trendora-chat-input"
        rows="1"
        maxlength="${MAX_MESSAGE_LENGTH}"
        placeholder="Ask about products, deals, or stock..."
        aria-label="Message Trendora AI"
      ></textarea>
      <button type="submit" class="trendora-chat-send" id="trendora-chat-send">Send</button>
    </form>
  `;

  document.body.append(launcher, panel);

  const messagesEl = document.getElementById("trendora-chat-messages");
  const formEl = document.getElementById("trendora-chat-form");
  const inputEl = document.getElementById("trendora-chat-input");
  const sendBtn = document.getElementById("trendora-chat-send");
  const closeBtn = document.getElementById("trendora-chat-close");

  let initializedWelcome = false;
  let isLoading = false;
  const conversationHistory = [];

  const scrollToBottom = () => {
    if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  };

  function appendMessage(text, { sender = "ai", isError = false, products = [], showSuggestions = false } = {}) {
    const row = document.createElement("div");
    row.className = `trendora-chat-msg ${sender === "user" ? "is-user" : "is-ai"}${isError ? " is-error" : ""}`;

    const bubble = document.createElement("div");
    bubble.className = "trendora-chat-bubble";
    bubble.textContent = text;
    row.appendChild(bubble);

    const cardsEl = buildProductCardsEl(products);
    if (cardsEl) row.appendChild(cardsEl);

    if (showSuggestions) {
      const chipsWrap = document.createElement("div");
      chipsWrap.className = "trendora-chat-suggestions";
      for (const q of QUICK_QUESTIONS) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "trendora-chat-chip";
        chip.textContent = q;
        chip.addEventListener("click", () => sendMessage(q));
        chipsWrap.appendChild(chip);
      }
      row.appendChild(chipsWrap);
    }

    messagesEl?.appendChild(row);
    scrollToBottom();
    return row;
  }

  function showTypingIndicator() {
    const row = document.createElement("div");
    row.className = "trendora-chat-msg is-ai";
    row.id = "trendora-chat-typing-row";
    row.innerHTML = `
      <div class="trendora-chat-bubble trendora-chat-typing" aria-label="Trendora AI is typing">
        <span></span><span></span><span></span>
      </div>
    `;
    messagesEl?.appendChild(row);
    scrollToBottom();
  }

  function hideTypingIndicator() {
    document.getElementById("trendora-chat-typing-row")?.remove();
  }

  function openPanel() {
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    if (!initializedWelcome) {
      initializedWelcome = true;
      appendMessage(WELCOME_MESSAGE, { sender: "ai", showSuggestions: true });
    }
    inputEl?.focus();
  }

  function closePanel() {
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  }

  async function sendMessage(rawText) {
    if (isLoading) return;
    const text = String(rawText ?? "").trim();
    if (!text) return;
    if (text.length > MAX_MESSAGE_LENGTH) {
      appendMessage(`Please keep your message within ${MAX_MESSAGE_LENGTH} characters.`, {
        sender: "ai",
        isError: true,
      });
      return;
    }

    appendMessage(text, { sender: "user" });
    if (inputEl) inputEl.value = "";

    isLoading = true;
    if (sendBtn) sendBtn.disabled = true;
    if (inputEl) inputEl.disabled = true;
    showTypingIndicator();

    try {
      const res = await fetch(`${CHATBOT_API_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: conversationHistory.slice(-6),
        }),
      });

      const data = await res.json().catch(() => null);
      hideTypingIndicator();

      if (!res.ok || !data?.success) {
        appendMessage(
          data?.error || "Trendora AI is temporarily unavailable. Please try again in a moment.",
          { sender: "ai", isError: true }
        );
        return;
      }

      const replyText = data.reply || "How can I help you shop on Trendora today?";
      conversationHistory.push({ role: "user", text }, { role: "assistant", text: replyText });
      if (conversationHistory.length > 6) {
        conversationHistory.splice(0, conversationHistory.length - 6);
      }

      appendMessage(replyText, {
        sender: "ai",
        products: Array.isArray(data.products) ? data.products : [],
      });
    } catch {
      hideTypingIndicator();
      appendMessage(
        "Unable to connect to Trendora AI right now. Please make sure the assistant service is running and try again.",
        { sender: "ai", isError: true }
      );
    } finally {
      isLoading = false;
      if (sendBtn) sendBtn.disabled = false;
      if (inputEl) {
        inputEl.disabled = false;
        inputEl.focus();
      }
    }
  }

  launcher.addEventListener("click", () => {
    if (panel.hidden) openPanel();
    else closePanel();
  });

  closeBtn?.addEventListener("click", closePanel);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) closePanel();
  });

  inputEl?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputEl.value);
    }
  });

  formEl?.addEventListener("submit", (e) => {
    e.preventDefault();
    e.stopPropagation();
    sendMessage(inputEl?.value);
  });
}
