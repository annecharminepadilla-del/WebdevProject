import { formatPrice, resolveAssetUrl } from "../../utils/utils.js";

export default function OrderItem(item) {
  const attrs = Object.entries(item.attributes || {})
    .map(([k, v]) => `<span class="cart-variant-pill">${k}: <strong>${v}</strong></span>`)
    .join("");

  return `
    <div class="order-line-item">
      <img src="${resolveAssetUrl(item.image)}" alt="${item.name}" width="72" height="72" loading="lazy">
      <div class="order-line-info">
        <strong>${item.name}</strong>
        <div class="cart-variants">${attrs}</div>
        <span class="small muted">${formatPrice(item.unitPrice)} × ${item.quantity}</span>
      </div>
      <strong class="order-line-sub">${formatPrice(item.subtotal)}</strong>
    </div>`;
}
