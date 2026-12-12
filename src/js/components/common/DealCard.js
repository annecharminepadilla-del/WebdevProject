import { formatPrice, renderRating, resolveAssetUrl } from "../../utils/utils.js";
import { getProductPricing } from "../../utils/promotions.js";
import { routes } from "../../utils/routes.js";

/**
 * Featured promotional deal card powered by centralized pricing/promotion helpers.
 */
export default function DealCard(product, { badgeLabel, highlightText, featured = false } = {}) {
  const pricing = getProductPricing(product);
  const badge = badgeLabel || (pricing.hasDiscount ? `${pricing.discountPercent}% OFF` : "Featured deal");

  const stockHtml =
    typeof product.stock === "number"
      ? product.stock <= 15
        ? `<span class="stock low">Only ${product.stock} left</span>`
        : `<span class="stock">In stock</span>`
      : "";

  const endingSoonHtml = pricing.isEndingSoon
    ? `<span class="deal-ending-pill">Ending soon</span>`
    : "";

  const expiryHtml = pricing.expirationLabel
    ? `<span class="deal-expiry ${pricing.isEndingSoon ? "is-ending-soon" : ""}">${pricing.expirationLabel}</span>`
    : "";

  return `
    <article class="deal-card ${featured ? "deal-card-featured" : ""}">
      <div class="deal-card-media">
        <span class="pill-coral">${badge}</span>
        ${endingSoonHtml}
        <img src="${resolveAssetUrl(product.image)}" alt="${product.name}" width="360" height="360" loading="lazy">
      </div>
      <div class="deal-card-body">
        <div class="deal-card-meta">
          <span class="chip">${product.category}</span>
          ${pricing.typeLabel ? `<span class="deal-type-chip">${pricing.typeLabel}</span>` : ""}
          ${renderRating(product.rating)}
        </div>
        <h3>${product.name}</h3>
        <p class="deal-card-desc">${highlightText || product.description}</p>
        <div class="deal-card-pricing">
          <span class="deal-price-now">${formatPrice(pricing.currentPrice)}</span>
          ${pricing.hasDiscount ? `<span class="deal-price-was">${formatPrice(pricing.originalPrice)}</span>` : ""}
          ${pricing.savings > 0 ? `<span class="deal-savings">Save ${formatPrice(pricing.savings)}</span>` : ""}
        </div>
        <div class="deal-card-status">
          ${stockHtml}
          ${expiryHtml}
        </div>
        <div class="deal-card-actions">
          <a href="${routes.product(product.id)}" class="btn btn-primary btn-sm">Shop now</a>
          <button type="button" class="btn btn-soft btn-sm" data-add-to-cart="${product.id}">
            Add to cart
          </button>
        </div>
      </div>
    </article>`;
}
