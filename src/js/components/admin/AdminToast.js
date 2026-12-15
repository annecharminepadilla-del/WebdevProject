const QUEUED_TOAST_KEY = "trendora_admin_queued_toast";
let lastToastKey = "";
let lastToastAt = 0;

const TOAST_ICONS = {
  success:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  error:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
  warning:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  info:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
};

function ensureToastRegion() {
  let region = document.getElementById("admin-toast-region");
  if (!region) {
    region = document.createElement("div");
    region.id = "admin-toast-region";
    region.className = "admin-toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.appendChild(region);
  }
  return region;
}

function dismissToast(toast) {
  if (!toast || toast.dataset.closing === "true") return;
  toast.dataset.closing = "true";
  toast.classList.add("is-leaving");
  setTimeout(() => toast.remove(), 180);
}

export function showAdminToast(message, { type = "success", duration = 3400 } = {}) {
  if (!message || typeof document === "undefined") return;

  const normalizedType = TOAST_ICONS[type] ? type : "info";
  const dedupeKey = `${normalizedType}:${message}`;
  const now = Date.now();
  if (dedupeKey === lastToastKey && now - lastToastAt < 400) return;
  lastToastKey = dedupeKey;
  lastToastAt = now;

  const region = ensureToastRegion();
  const toast = document.createElement("div");
  toast.className = `admin-toast is-${normalizedType}`;
  toast.setAttribute("role", normalizedType === "error" ? "alert" : "status");

  const iconEl = document.createElement("span");
  iconEl.className = "admin-toast-icon";
  iconEl.innerHTML = TOAST_ICONS[normalizedType];

  const text = document.createElement("span");
  text.className = "admin-toast-text";
  text.textContent = message;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "admin-toast-close";
  closeBtn.setAttribute("aria-label", "Dismiss notification");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", () => dismissToast(toast));

  toast.append(iconEl, text, closeBtn);
  region.appendChild(toast);

  while (region.children.length > 4) {
    region.firstElementChild?.remove();
  }

  if (duration > 0) {
    setTimeout(() => dismissToast(toast), duration);
  }
}

export function queueAdminToast(message, options = {}) {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(QUEUED_TOAST_KEY, JSON.stringify({ message, options }));
  } catch {
    // Ignore storage quota errors for optional toast persistence
  }
}

export function consumeQueuedAdminToast() {
  try {
    if (typeof sessionStorage === "undefined") return;
    const raw = sessionStorage.getItem(QUEUED_TOAST_KEY);
    if (!raw) return;
    sessionStorage.removeItem(QUEUED_TOAST_KEY);
    const parsed = JSON.parse(raw);
    if (parsed?.message) showAdminToast(parsed.message, parsed.options || {});
  } catch {
    // Ignore malformed payload
  }
}
