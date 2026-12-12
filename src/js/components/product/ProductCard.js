import { formatPrice, renderRating, resolveAssetUrl } from "../../utils/utils.js";
import { getProductPricing } from "../../utils/promotions.js";
import { routes } from "../../utils/routes.js";

export default function ProductCard(product) {
  const pricing = getProductPricing(product);
  const badgeText = pricing.hasDiscount
    ? `${pricing.discountPercent}% OFF`
    : product.rating >= 4.8
    ? "Top rated"
    : "";
  const badge = badgeText ? `<span class="card-badge">${badgeText}</span>` : "";
  const endingSoonBadge = pricing.isEndingSoon
    ? `<span class="card-badge-ending">Ending soon</span>`
    : "";

  const outOfStock = typeof product.stock === "number" && product.stock <= 0;
  const stock =
    typeof product.stock === "number"
      ? outOfStock
        ? `<span class="stock low">Out of stock</span>`
        : product.stock <= 15
        ? `<span class="stock low">Only ${product.stock} left</span>`
        : `<span class="stock">In stock</span>`
      : "";

  const priceHtml = pricing.hasDiscount
    ? `<div class="card-price-row">
         <p class="card-price">${formatPrice(pricing.currentPrice)}</p>
         <span class="card-price-old">${formatPrice(pricing.originalPrice)}</span>
       </div>`
    : `<p class="card-price">${formatPrice(pricing.currentPrice)}</p>`;

  const expiryHtml = pricing.expirationLabel
    ? `<span class="card-expiry ${pricing.isEndingSoon ? "is-ending-soon" : ""}">${pricing.expirationLabel}</span>`
    : "";

  return `
    <article class="card">
      <a href="${routes.product(product.id)}" class="card-link">
        <div class="card-media">
          ${badge}
          ${endingSoonBadge}
          <img src="${resolveAssetUrl(product.image)}" alt="${product.name}" width="400" height="400" loading="lazy">
        </div>
        <div class="card-body">
          <span class="chip">${product.category}</span>
          <h3 class="card-title">${product.name}</h3>
          ${renderRating(product.rating)}
          ${priceHtml}
          <div class="card-status-row">
            ${stock}
            ${expiryHtml}
          </div>
        </div>
      </a>
      <div class="card-footer">
        <button type="button" class="btn btn-soft btn-sm btn-block" data-add-to-cart="${product.id}" ${outOfStock ? "disabled" : ""}>
          ${outOfStock ? "Out of stock" : "Add to cart"}
        </button>
      </div>
    </article>`;
}
