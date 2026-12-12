// USEHOOKS
export const formatPrice = (n) =>
  "₱" + Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Resolves project-relative asset paths (e.g. "src/assets/images/..." or "uploads/...")
 * into valid URLs from any page depth. Leaves http(s), data:, and file: URLs untouched.
 */
export const resolveAssetUrl = (path) => {
  if (!path) return "";
  const s = String(path).trim();
  if (/^(https?:|data:|blob:|file:)/i.test(s)) return s;
  const clean = s.replace(/^\.?\//, "");
  return new URL(`../../../${clean}`, import.meta.url).href;
};

export const getDiscountPercent = (product) =>
  product?.originalPrice && product.originalPrice > product.price
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0;

export const renderRating = (rating) =>
  `<span class="card-rating"><span class="star" aria-hidden="true">★</span> ${rating.toFixed(1)}</span>`;

// ICONS
const ICONS = {
  search: `<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>`,
  cart: `<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L21 8H6"/>`,
  truck: `<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>`,
  headset: `<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>`,
  tag: `<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>`,
  shield: `<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="m9 12 2 2 4-4"/>`,
  returnBox: `<path d="M3 7v5h5"/><path d="M3.5 12A9 9 0 1 0 6 5.7L3 8"/>`,
  ticket: `<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>`,
  arrow: `<path d="M5 12h14M13 6l6 6-6 6"/>`,
  shirt: `<path d="M20.4 6.6 16 4a4 4 0 0 1-8 0L3.6 6.6a1 1 0 0 0-.4 1.3l1.3 2.6a1 1 0 0 0 1.3.4L7 10v10h10V10l1.2.9a1 1 0 0 0 1.3-.4l1.3-2.6a1 1 0 0 0-.4-1.3z"/>`,
  shoe: `<path d="M2 18h20v-2.5a3 3 0 0 0-2.4-2.9L14 11.5 11 7H7v4H3z"/><path d="M2 18v-4"/>`,
  bag: `<rect x="5" y="7" width="14" height="14" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2M9 14h6"/>`,
  watch: `<circle cx="12" cy="12" r="5"/><path d="M12 10v2l1 1M9 7l1-4h4l1 4M9 17l1 4h4l1-4"/>`,
  home: `<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>`,
  gpu: `<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="9" cy="12" r="2.5"/><circle cx="15.5" cy="12" r="2.5"/><path d="M6 18v2M10 18v2"/>`,
  dashboard: `<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>`,
  package: `<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/>`,
  tags: `<path d="M7 7h.01M3 11V4a1 1 0 0 1 1-1h7l8 8-7 7z"/><path d="m14 21 7-7-8-8"/>`,
  warehouse: `<path d="M3 21V9l9-5 9 5v12"/><path d="M9 21v-6h6v6"/><path d="M9 11h6"/>`,
  users: `<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 20a5 5 0 0 1 5-4"/>`,
  store: `<path d="M3 9 5 4h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8"/>`,
  logout: `<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>`,
};

export const icon = (name, size = 24) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.tag}</svg>`;

const CATEGORY_ICONS = {
  Gadgets: "headset",
  Clothing: "shirt",
  Footwear: "shoe",
  Bags: "bag",
  Accessories: "watch",
  Gaming: "gpu",
};
export const categoryIcon = (category, size = 28) => icon(CATEGORY_ICONS[category] || "tag", size);

// RENDER TARGET
// Writes html into a container once. Re-running a section's render is a no-op,
// so nothing is ever duplicated and the surrounding layout is never replaced.
export function mount(target, html) {
  const el = typeof target === "string" ? document.getElementById(target) : target;
  if (!el || el.dataset.mounted) return el;
  el.innerHTML = html;  
  el.dataset.mounted = "true";
  return el;
}

// BTN FEED BACK
export function flash(btn, text, ms = 1200) {
  const original = btn.innerHTML;
  btn.textContent = text;
  btn.disabled = true;
  setTimeout(() => {
    btn.innerHTML = original;
    btn.disabled = false;
  }, ms);
}
