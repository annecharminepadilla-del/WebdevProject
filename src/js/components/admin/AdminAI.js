import { CHATBOT_API_URL } from "../../config/api.js";
import { getAdminAiToken } from "../../services/authService.js";
import { formatPrice } from "../../utils/utils.js";
import { showAdminToast } from "./AdminToast.js";

const ADMIN_WELCOME =
  "Welcome to Trendora Admin AI. I can help you analyze store performance, monitor inventory, review customer insights, and make approved inventory adjustments.";

const ADMIN_PROMPTS = [
  "Show low-stock products.",
  "Show out-of-stock products.",
  "Which products sell the most?",
  "Who are our top customers?",
  "Show this month's revenue.",
  "Show recent orders.",
];

function appendInlineFormatted(parent, text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const strong = document.createElement("strong");
      strong.textContent = part.slice(2, -2);
      parent.appendChild(strong);
    } else if (part) {
      parent.appendChild(document.createTextNode(part));
    }
  }
}

function renderSafeMarkdown(container, rawText) {
  const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
  let listEl = null;
  let listTag = null;

  const flushList = () => {
    if (listEl) {
      container.appendChild(listEl);
      listEl = null;
      listTag = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^---+$/.test(line)) {
      flushList();
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const h = document.createElement("h4");
      appendInlineFormatted(h, headingMatch[1]);
      container.appendChild(h);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listTag !== "ul") {
        flushList();
        listTag = "ul";
        listEl = document.createElement("ul");
      }
      const li = document.createElement("li");
      appendInlineFormatted(li, ulMatch[1]);
      listEl.appendChild(li);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listTag !== "ol") {
        flushList();
        listTag = "ol";
        listEl = document.createElement("ol");
      }
      const li = document.createElement("li");
      appendInlineFormatted(li, olMatch[1]);
      listEl.appendChild(li);
      continue;
    }

    flushList();
    const p = document.createElement("p");
    appendInlineFormatted(p, line);
    container.appendChild(p);
  }

  flushList();
}

function renderAnalyticsBlock(analytics) {
  if (!analytics || typeof analytics !== "object") return null;

  const box = document.createElement("div");
  box.className = "admin-ai-card";

  const title = document.createElement("div");
  title.className = "admin-ai-card-title";
  title.textContent = analytics.title || "Analytics Summary";
  box.appendChild(title);

  if (analytics.type === "revenue_summary" && analytics.summary) {
    const s = analytics.summary;
    const grid = document.createElement("div");
    grid.className = "admin-ai-kv-list";
    const pairs = [
      ["Gross Sales (All Time)", formatPrice(s.grossSalesAllTime)],
      ["This Month", formatPrice(s.thisMonthRevenue)],
      ["Last Month", formatPrice(s.lastMonthRevenue)],
      ["Today", formatPrice(s.todayRevenue)],
      ["Average Order Value", formatPrice(s.averageOrderValue)],
      ["Orders (Valid / Pending / Cancelled)", `${s.validOrderCount} / ${s.pendingCount} / ${s.cancelledCount}`],
    ];
    for (const [k, v] of pairs) {
      const row = document.createElement("div");
      row.className = "admin-ai-kv";
      const label = document.createElement("span");
      label.textContent = k;
      const val = document.createElement("strong");
      val.textContent = v;
      row.append(label, val);
      grid.appendChild(row);
    }
    box.appendChild(grid);
    return box;
  }

  if (!Array.isArray(analytics.rows) || !analytics.rows.length) return null;

  const table = document.createElement("table");
  table.className = "admin-ai-table";
  const tbody = document.createElement("tbody");

  for (const r of analytics.rows) {
    const tr = document.createElement("tr");
    if (analytics.type === "top_products") {
      tr.innerHTML = `<td></td><td></td><td></td>`;
      tr.children[0].textContent = r.name;
      tr.children[1].textContent = `${r.unitsSold} sold`;
      tr.children[2].textContent = formatPrice(r.revenue);
    } else if (analytics.type === "top_customers") {
      tr.innerHTML = `<td></td><td></td><td></td>`;
      tr.children[0].textContent = r.name;
      tr.children[1].textContent = `${r.orderCount} orders`;
      tr.children[2].textContent = formatPrice(r.totalSpent);
    } else if (analytics.type === "sales_by_category") {
      tr.innerHTML = `<td></td><td></td><td></td>`;
      tr.children[0].textContent = r.category;
      tr.children[1].textContent = `${r.unitsSold} units`;
      tr.children[2].textContent = formatPrice(r.revenue);
    } else if (analytics.type === "inventory_list") {
      tr.innerHTML = `<td></td><td></td><td></td><td></td>`;
      tr.children[0].textContent = r.name;
      tr.children[1].textContent = r.category || "";
      tr.children[2].textContent = `${r.stock} units`;
      const pill = document.createElement("span");
      const statusText = r.status || (r.stock === 0 ? "Out of Stock" : r.stock <= 5 ? "Low Stock" : "In Stock");
      pill.className = `stock-pill ${
        statusText === "Out of Stock"
          ? "stock-out_of_stock"
          : statusText === "Low Stock"
          ? "stock-low_stock"
          : "stock-in_stock"
      }`;
      pill.textContent = statusText;
      tr.children[3].appendChild(pill);
    } else if (analytics.type === "recent_orders") {
      tr.innerHTML = `<td></td><td></td><td></td>`;
      tr.children[0].textContent = r.orderNumber;
      tr.children[1].textContent = r.status;
      tr.children[2].textContent = formatPrice(r.total);
    } else {
      tr.innerHTML = `<td></td><td></td>`;
      tr.children[0].textContent = r.name || r.label || "";
      tr.children[1].textContent = r.stock !== undefined ? `${r.stock} units` : "";
    }
    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  box.appendChild(table);
  return box;
}

export function initAdminAI(session) {
  if (typeof document === "undefined") return;
  if (!document.body.classList.contains("admin-body")) return;
  if (!session || session.role !== "admin") return;
  if (document.getElementById("admin-ai-launcher")) return;

  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.id = "admin-ai-launcher";
  launcher.className = "admin-ai-launcher";
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "admin-ai-panel");
  launcher.innerHTML = `
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 2L15 8.5L22 9.5L17 14L18.5 21L12 17.5L5.5 21L7 14L2 9.5L9 8.5L12 2Z"/>
    </svg>
    <span>Admin AI</span>
  `;

  const panel = document.createElement("section");
  panel.id = "admin-ai-panel";
  panel.className = "admin-ai-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Trendora Admin AI");
  panel.hidden = true;

  panel.innerHTML = `
    <div class="admin-ai-head">
      <div>
        <h2 class="admin-ai-title">Trendora Admin AI</h2>
        <p class="admin-ai-sub">Operations, analytics &amp; inventory assistant</p>
      </div>
      <button type="button" class="admin-ai-close" id="admin-ai-close" aria-label="Close Admin AI">×</button>
    </div>
    <div class="admin-ai-messages" id="admin-ai-messages"></div>
    <form class="admin-ai-form" id="admin-ai-form" method="post" action="javascript:void(0)" novalidate>
      <textarea
        id="admin-ai-input"
        class="admin-ai-input"
        rows="1"
        maxlength="1000"
        placeholder="Ask about revenue, top customers, stock, or adjustments..."
        aria-label="Message Trendora Admin AI"
      ></textarea>
      <button type="submit" class="btn btn-primary btn-sm" id="admin-ai-send">Send</button>
    </form>
  `;

  document.body.append(launcher, panel);

  const messagesEl = document.getElementById("admin-ai-messages");
  const formEl = document.getElementById("admin-ai-form");
  const inputEl = document.getElementById("admin-ai-input");
  const sendBtn = document.getElementById("admin-ai-send");
  const closeBtn = document.getElementById("admin-ai-close");

  let initialized = false;
  let isLoading = false;
  const history = [];

  const scrollToBottom = () => {
    if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  };

  function buildConfirmationCard(pendingAction) {
    const card = document.createElement("div");
    card.className = "admin-ai-confirm-card";

    const heading = document.createElement("strong");
    heading.textContent = "Confirm Inventory Adjustment";

    const details = document.createElement("div");
    details.className = "admin-ai-kv-list";
    const deltaText = pendingAction.delta >= 0 ? `+${pendingAction.delta}` : `${pendingAction.delta}`;
    for (const [k, v] of [
      ["Product", pendingAction.productName],
      ["Current Stock", String(pendingAction.currentStock)],
      ["Adjustment", deltaText],
      ["New Stock", String(pendingAction.newStock)],
    ]) {
      const row = document.createElement("div");
      row.className = "admin-ai-kv";
      const s = document.createElement("span");
      s.textContent = k;
      const b = document.createElement("strong");
      b.textContent = v;
      row.append(s, b);
      details.appendChild(row);
    }

    const actions = document.createElement("div");
    actions.className = "admin-ai-confirm-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-soft btn-sm";
    cancelBtn.textContent = "Cancel";

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "btn btn-primary btn-sm";
    confirmBtn.textContent = "Confirm Adjustment";

    cancelBtn.addEventListener("click", () => {
      cancelBtn.disabled = true;
      confirmBtn.disabled = true;
      actions.replaceWith(Object.assign(document.createElement("p"), {
        className: "muted small",
        textContent: "Adjustment cancelled.",
      }));
    });

    confirmBtn.addEventListener("click", async () => {
      const token = getAdminAiToken();
      if (!token) {
        showAdminToast("Admin AI session expired. Please sign in again.", { type: "error" });
        return;
      }
      cancelBtn.disabled = true;
      confirmBtn.disabled = true;
      confirmBtn.textContent = "Applying...";

      try {
        const res = await fetch(`${CHATBOT_API_URL}/api/admin/actions/confirm`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ confirmationToken: pendingAction.confirmationToken }),
        });
        const data = await res.json().catch(() => null);

        if (!res.ok || !data?.success) {
          const errMsg = data?.error || "Failed to confirm adjustment.";
          showAdminToast(errMsg, { type: "error" });
          appendMsg(errMsg, { sender: "ai", isError: true });
          confirmBtn.textContent = "Failed";
          return;
        }

        actions.replaceWith(Object.assign(document.createElement("p"), {
          className: "text-primary small",
          textContent: `Applied · New stock: ${data.product.newStock}`,
        }));
        showAdminToast(`Updated "${data.product.name}" stock to ${data.product.newStock}.`, {
          type: "success",
        });
        appendMsg(data.reply, { sender: "ai" });
        window.dispatchEvent(new CustomEvent("trendora:inventory-updated", { detail: data.product }));
      } catch {
        showAdminToast("Unable to reach Admin AI server.", { type: "error" });
        confirmBtn.disabled = false;
        cancelBtn.disabled = false;
        confirmBtn.textContent = "Confirm";
      }
    });

    actions.append(cancelBtn, confirmBtn);
    card.append(heading, details, actions);
    return card;
  }

  function appendMsg(text, { sender = "ai", isError = false, analytics = null, pendingAction = null, showPrompts = false } = {}) {
    const row = document.createElement("div");
    row.className = `admin-ai-msg ${sender === "user" ? "is-user" : "is-ai"}${isError ? " is-error" : ""}`;

    const bubble = document.createElement("div");
    bubble.className = "admin-ai-bubble";
    if (sender === "user") {
      bubble.textContent = text;
    } else {
      renderSafeMarkdown(bubble, text);
    }
    row.appendChild(bubble);

    const analyticsEl = renderAnalyticsBlock(analytics);
    if (analyticsEl) row.appendChild(analyticsEl);

    if (pendingAction) {
      row.appendChild(buildConfirmationCard(pendingAction));
    }

    if (showPrompts) {
      const chips = document.createElement("div");
      chips.className = "admin-ai-prompts";
      for (const prompt of ADMIN_PROMPTS) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "admin-ai-chip";
        chip.textContent = prompt;
        chip.addEventListener("click", () => sendAdminMessage(prompt));
        chips.appendChild(chip);
      }
      row.appendChild(chips);
    }

    messagesEl?.appendChild(row);
    scrollToBottom();
  }

  async function sendAdminMessage(rawText) {
    if (isLoading) return;
    const text = String(rawText ?? "").trim();
    if (!text) return;

    const token = getAdminAiToken();
    if (!token) {
      appendMsg(
        "Your Admin AI session token is missing or expired (make sure the Cloudflare Worker is running and sign in again).",
        { sender: "ai", isError: true }
      );
      return;
    }

    appendMsg(text, { sender: "user" });
    if (inputEl) inputEl.value = "";

    isLoading = true;
    if (sendBtn) sendBtn.disabled = true;
    if (inputEl) inputEl.disabled = true;

    const loadingEl = document.createElement("div");
    loadingEl.className = "admin-ai-msg is-ai";
    loadingEl.id = "admin-ai-loading";
    loadingEl.innerHTML = `<div class="admin-ai-bubble muted">Analyzing store data...</div>`;
    messagesEl?.appendChild(loadingEl);
    scrollToBottom();

    try {
      const res = await fetch(`${CHATBOT_API_URL}/api/admin/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: text, history: history.slice(-6) }),
      });

      const data = await res.json().catch(() => null);
      loadingEl.remove();

      if (!res.ok || !data?.success) {
        appendMsg(data?.error || "Admin AI is unavailable right now.", { sender: "ai", isError: true });
        return;
      }

      const replyText = data.reply || "Done.";
      history.push({ role: "user", text }, { role: "assistant", text: replyText });
      if (history.length > 6) history.splice(0, history.length - 6);

      appendMsg(replyText, {
        sender: "ai",
        analytics: data.analytics || null,
        pendingAction: data.pendingAction || null,
      });
    } catch {
      loadingEl.remove();
      appendMsg("Unable to connect to Trendora Admin AI. Please ensure the Worker is running.", {
        sender: "ai",
        isError: true,
      });
    } finally {
      isLoading = false;
      if (sendBtn) sendBtn.disabled = false;
      if (inputEl) {
        inputEl.disabled = false;
        inputEl.focus();
      }
    }
  }

  function openPanel() {
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    if (!initialized) {
      initialized = true;
      appendMsg(ADMIN_WELCOME, { sender: "ai", showPrompts: true });
    }
    inputEl?.focus();
  }

  function closePanel() {
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
  }

  launcher.addEventListener("click", () => {
    if (panel.hidden) openPanel();
    else closePanel();
  });

  closeBtn?.addEventListener("click", closePanel);

  inputEl?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendAdminMessage(inputEl.value);
    }
  });

  formEl?.addEventListener("submit", (e) => {
    e.preventDefault();
    e.stopPropagation();
    sendAdminMessage(inputEl?.value);
  });
}
