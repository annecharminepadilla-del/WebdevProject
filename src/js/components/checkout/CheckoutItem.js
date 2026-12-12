import { formatPrice, resolveAssetUrl } from "../../utils/utils.js";

export default function CheckoutItem(item) {
  const attrs = Object.entries(item.attributes || {})
    .map(([k, v]) => `${k}: ${v}`)
    .join(" · ");

  return `
    <div class="checkout-item">
      <img src="${resolveAssetUrl(item.image)}" alt="${item.name}" width="64" height="64" loading="lazy">
      <div class="checkout-item-info">
        <strong>${item.name}</strong>
        ${attrs ? `<span class="small muted">${attrs}</span>` : ""}
        <span class="small muted">${formatPrice(item.unitPrice)} × ${item.qty}</span>
      </div>
      <strong class="checkout-item-sub">${formatPrice(item.subtotal)}</strong>
    </div>`;
}
