import { formatPrice, icon, resolveAssetUrl } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";

function renderAttributes(attributes = {}) {
  const entries = Object.entries(attributes);
  if (!entries.length) return "";
  return entries
    .map(([k, v]) => `<span class="cart-variant-pill">${k}: <strong>${v}</strong></span>`)
    .join("");
}

export default function CartItem(item) {
  const stockBadge = item.outOfStock
    ? `<span class="stock low">Out of stock</span>`
    : item.lowStock
    ? `<span class="stock low">Only ${item.availableStock} left</span>`
    : `<span class="stock">${item.availableStock} available</span>`;

  const priceHtml =
    item.hasDiscount && item.originalPrice
      ? `<div class="cart-unit-price">
           <strong>${formatPrice(item.unitPrice)}</strong>
           <span class="card-price-old">${formatPrice(item.originalPrice)}</span>
         </div>`
      : `<div class="cart-unit-price"><strong>${formatPrice(item.unitPrice)}</strong></div>`;

  return `
    <article class="cart-item ${item.outOfStock ? "is-unavailable" : ""}" data-cart-key="${item.key}">
      <label class="cart-check-wrap" aria-label="Select ${item.name}">
        <input type="checkbox" class="cart-checkbox" data-select-item="${item.key}" ${
          item.selected ? "checked" : ""
        } ${item.outOfStock ? "disabled" : ""}>
      </label>

      <a href="${routes.product(item.productId)}" class="cart-item-media">
        <img src="${resolveAssetUrl(item.image)}" alt="${item.name}" width="96" height="96" loading="lazy">
      </a>

      <div class="cart-item-info">
        <div class="cart-item-top">
          <div>
            ${item.brand ? `<span class="cart-brand">${item.brand}</span>` : ""}
            <a href="${routes.product(item.productId)}" class="cart-item-title">${item.name}</a>
          </div>
          <button type="button" class="cart-remove-btn" data-remove-item="${item.key}" aria-label="Remove ${item.name}">
            ${icon("returnBox", 14)} Remove
          </button>
        </div>

        <div class="cart-variants">
          ${renderAttributes(item.attributes)}
          ${stockBadge}
        </div>

        <div class="cart-item-bottom">
          ${priceHtml}

          <div class="qty cart-qty">
            <button type="button" data-qty-dec="${item.key}" aria-label="Decrease quantity" ${
              item.qty <= 1 || item.outOfStock ? "disabled" : ""
            }>−</button>
            <input type="number" value="${item.qty}" min="1" max="${item.availableStock}" readonly aria-label="Quantity">
            <button type="button" data-qty-inc="${item.key}" aria-label="Increase quantity" ${
              item.qty >= item.availableStock || item.outOfStock ? "disabled" : ""
            }>+</button>
          </div>

          <div class="cart-item-subtotal">
            <span class="muted small">Subtotal</span>
            <strong>${formatPrice(item.subtotal)}</strong>
          </div>
        </div>
      </div>
    </article>`;
}
