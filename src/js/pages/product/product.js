import "../../utils/layout.js";
import { getActiveProducts, getProductById, resolveVariant } from "../../services/productService.js";
import { getProductPricing } from "../../utils/promotions.js";
import { formatPrice, renderRating, flash, icon, resolveAssetUrl } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import ProductCard from "../../components/product/ProductCard.js";
import { addToCart } from "../../services/cartService.js";

const root = document.getElementById("product-root");
const id = new URLSearchParams(location.search).get("id");

async function initProduct() {
  try {
    const product = await getProductById(id);
    if (!product) {
      root.innerHTML = `
        <div class="empty-state" style="margin-top:48px">
          <h1>Product not found</h1>
          <p class="muted">The product you're looking for doesn't exist or was removed.</p>
          <a href="${routes.shop()}" class="btn btn-primary">Back to shop</a>
        </div>`;
      return;
    }
    const related = await getRelated(product);
    renderProduct(product, related);
  } catch (err) {
    root.innerHTML = `
      <div class="empty-state" style="margin-top:48px">
        <h1>Unable to load product</h1>
        <p class="muted">${err.message}</p>
        <a href="${routes.shop()}" class="btn btn-primary">Back to shop</a>
      </div>`;
  }
}

async function getRelated(p, limit = 4) {
  const all = await getActiveProducts();
  const same = all.filter((x) => x.category === p.category && String(x.id) !== String(p.id));
  const others = all.filter((x) => x.category !== p.category);
  return [...same, ...others].slice(0, limit);
}

function renderProduct(p, related = []) {
  document.title = `${p.name} | Trendora`;

  const gallery = (Array.isArray(p.images) && p.images.length ? p.images : [p.image]).map(
    resolveAssetUrl
  );
  const colors = [
    { name: "Black", hex: "#111111" },
    { name: "Gray", hex: "#a3a8a5" },
    { name: "Mint", hex: "#b9e8c8" },
    { name: "Navy", hex: "#1e3a5f" },
  ];
  const pricing = getProductPricing(p);
  const monthly = pricing.currentPrice / 6;
  const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
  const initialVariant = hasVariants ? p.variants[0] : null;
  const initialStock = initialVariant ? initialVariant.stock : p.stock;

  const variantHtml = hasVariants
    ? `<fieldset class="option-group">
         <legend>Choose option: <span class="muted" id="variant-label">${Object.values(initialVariant.attributes).join(" · ")}</span></legend>
         <div class="pill-row" style="margin-bottom:0">
           ${p.variants
             .map(
               (v, i) => `
               <button type="button" class="pill" data-variant-id="${v.id}" aria-pressed="${i === 0 ? "true" : "false"}" ${v.stock <= 0 ? "disabled" : ""}>
                 ${Object.values(v.attributes).join(" / ")}${v.stock <= 0 ? " (Out)" : ""}
               </button>`
             )
             .join("")}
         </div>
       </fieldset>`
    : `<fieldset class="option-group">
         <legend>Choose a color: <span class="muted" id="color-name">${colors[0].name}</span></legend>
         <div class="swatches">
           ${colors
             .map(
               (c, i) => `
             <label class="swatch" style="--swatch:${c.hex}">
               <input type="radio" name="color" value="${c.name}" ${i === 0 ? "checked" : ""}>
               <span class="sr-only">${c.name}</span>
             </label>`
             )
             .join("")}
         </div>
       </fieldset>`;

  root.innerHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="${routes.home()}">Home</a><span>/</span>
      <a href="${routes.shop()}">Shop</a><span>/</span>
      <a href="${routes.shop({ category: p.category })}">${p.category}</a><span>/</span>
      <span aria-current="page">${p.name}</span>
    </nav>

    <section class="product-detail">
      <div class="gallery">
        <div class="gallery-main">
          <img id="main-image" src="${gallery[0]}" alt="${p.name}">
        </div>
        <div class="gallery-thumbs-wrap">
          ${
            gallery.length > 4
              ? `<button type="button" class="thumb-scroll-btn thumb-scroll-prev" id="thumbs-prev" aria-label="Previous thumbnails">‹</button>`
              : ""
          }
          <div class="gallery-thumbs ${gallery.length > 4 ? "is-scrollable" : ""}" id="gallery-thumbs">
            ${gallery
              .map(
                (src, i) => `
              <button type="button" class="thumb ${i === 0 ? "active" : ""}" data-src="${src}" aria-label="View image ${i + 1}">
                <img src="${src}" alt="">
              </button>`
              )
              .join("")}
          </div>
          ${
            gallery.length > 4
              ? `<button type="button" class="thumb-scroll-btn thumb-scroll-next" id="thumbs-next" aria-label="Next thumbnails">›</button>`
              : ""
          }
        </div>
      </div>

      <div class="product-info">
        <span class="chip">${p.category}</span>
        <h1>${p.name}</h1>
        <p class="muted">${p.description}</p>
        <div class="rating-row">${renderRating(p.rating)} <span class="muted small">· 121 reviews</span></div>

        <hr>

        <div class="price-block">
          <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
            <p class="price-lg">${formatPrice(pricing.currentPrice)}</p>
            ${pricing.hasDiscount ? `<span class="card-price-old">${formatPrice(pricing.originalPrice)}</span><span class="chip">${pricing.discountPercent}% OFF</span>` : ""}
          </div>
          <p class="installment">or ${formatPrice(monthly)}/month · <strong>6 months financing</strong></p>
        </div>

        <hr>

        ${variantHtml}

        <hr>

        <div class="qty-row">
          <div class="qty">
            <button type="button" id="qty-dec" aria-label="Decrease quantity">−</button>
            <input type="number" id="qty" value="1" min="1" max="${Math.max(1, initialStock)}" readonly aria-label="Quantity">
            <button type="button" id="qty-inc" aria-label="Increase quantity">+</button>
          </div>
          <p class="small" id="stock-status">
            ${
              initialStock > 0
                ? `Only <strong class="text-coral">${initialStock} items</strong> left!<br><span class="muted">Don't miss it</span>`
                : `<strong class="text-coral">Out of stock</strong>`
            }
          </p>
        </div>

        <div class="actions">
          <button type="button" class="btn btn-primary" id="buy-now">Buy now</button>
          <button type="button" class="btn btn-soft" id="add-cart">${icon("cart", 18)} Add to cart</button>
        </div>

        <div class="info-box">
          <div class="info-row">
            <span class="info-icon">${icon("truck", 20)}</span>
            <div>
              <strong>Free delivery</strong>
              <p class="muted small">Enter your postal code for delivery availability</p>
            </div>
          </div>
          <div class="info-row">
            <span class="info-icon">${icon("returnBox", 20)}</span>
            <div>
              <strong>Return delivery</strong>
              <p class="muted small">Free 30-day delivery returns.</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="tabs-section">
      <div class="tabs" role="tablist">
        <button type="button" class="tab" role="tab" data-tab="description" aria-selected="true">Description</button>
        <button type="button" class="tab" role="tab" data-tab="details" aria-selected="false">Details</button>
        <button type="button" class="tab" role="tab" data-tab="reviews" aria-selected="false">Reviews</button>
      </div>
      <div class="tab-panel" role="tabpanel" id="tab-panel"></div>
    </section>

    <section class="section">
      <div class="section-head">
        <div>
          <h2>You may also like</h2>
          <p>More from ${p.category} and beyond</p>
        </div>
        <a href="${routes.shop({ category: p.category })}" class="see-all">View more ${icon("arrow", 16)}</a>
      </div>
      <div class="product-grid">${related.map(ProductCard).join("")}</div>
    </section>`;

  wireEvents(p);
}

function wireEvents(p) {
  // Gallery
  const mainImg = document.getElementById("main-image");
  const thumbsTrack = document.getElementById("gallery-thumbs");
  document.getElementById("thumbs-prev")?.addEventListener("click", () => {
    thumbsTrack?.scrollBy({ left: -240, behavior: "smooth" });
  });
  document.getElementById("thumbs-next")?.addEventListener("click", () => {
    thumbsTrack?.scrollBy({ left: 240, behavior: "smooth" });
  });
  document.querySelectorAll(".thumb").forEach((thumb) =>
    thumb.addEventListener("click", () => {
      document.querySelector(".thumb.active")?.classList.remove("active");
      thumb.classList.add("active");
      mainImg.src = thumb.dataset.src;
    })
  );

  let selectedVariantId = Array.isArray(p.variants) && p.variants.length ? p.variants[0].id : null;
  let selectedColor = "Black";
  let currentMaxStock = selectedVariantId ? p.variants[0].stock : p.stock;

  // Color (for products without explicit variants)
  document.querySelectorAll('input[name="color"]').forEach((input) =>
    input.addEventListener("change", () => {
      selectedColor = input.value;
      const el = document.getElementById("color-name");
      if (el) el.textContent = input.value;
    })
  );

  // Quantity
  const qty = document.getElementById("qty");
  const dec = document.getElementById("qty-dec");
  const inc = document.getElementById("qty-inc");
  const stockStatus = document.getElementById("stock-status");
  const setQty = (n) => {
    const max = Math.max(1, currentMaxStock);
    qty.max = max;
    qty.value = Math.min(Math.max(n, 1), max);
    dec.disabled = Number(qty.value) <= 1;
    inc.disabled = Number(qty.value) >= max || currentMaxStock <= 0;
  };
  dec.addEventListener("click", () => setQty(Number(qty.value) - 1));
  inc.addEventListener("click", () => setQty(Number(qty.value) + 1));
  setQty(1);

  // Explicit variant selector
  document.querySelectorAll("[data-variant-id]").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelector('[data-variant-id][aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-pressed", "true");
      selectedVariantId = btn.dataset.variantId;
      const variant = resolveVariant(p, selectedVariantId);
      if (variant) {
        currentMaxStock = variant.stock;
        const label = document.getElementById("variant-label");
        if (label) label.textContent = Object.values(variant.attributes).join(" · ");
        if (stockStatus) {
          stockStatus.innerHTML =
            currentMaxStock > 0
              ? `Only <strong class="text-coral">${currentMaxStock} items</strong> left!<br><span class="muted">Don't miss it</span>`
              : `<strong class="text-coral">Out of stock</strong>`;
        }
        setQty(Number(qty.value));
      }
    })
  );

  // Cart
  const getCartPayload = () =>
    selectedVariantId
      ? { variantId: selectedVariantId }
      : { attributes: { Color: selectedColor } };

  const addBtn = document.getElementById("add-cart");
  addBtn.addEventListener("click", async () => {
    const res = await addToCart(p.id, Number(qty.value), getCartPayload());
    flash(addBtn, res.ok ? "Added ✓" : "Out of stock");
  });
  document.getElementById("buy-now").addEventListener("click", async () => {
    const res = await addToCart(p.id, Number(qty.value), { ...getCartPayload(), selected: true });
    if (res.ok) {
      location.href = routes.checkout();
    }
  });

  // Tabs
  const tabContent = {
    description: `
      <p>${p.description}</p>
      <p>Built for everyday use with quality materials and a clean, minimal design that fits any setup.</p>`,
    details: `
      <dl class="spec-list">
        <dt>Category</dt><dd>${p.category}</dd>
        <dt>Product ID</dt><dd>#${String(p.id).padStart(4, "0")}</dd>
        <dt>Rating</dt><dd>${p.rating} / 5</dd>
        <dt>Stock</dt><dd>${p.stock} units available</dd>
      </dl>`,
    reviews: `
      <p>${renderRating(p.rating)} <span class="muted">out of 5</span></p>
      <p class="muted">No written reviews yet. Be the first to review this product.</p>`,
  };

  const panel = document.getElementById("tab-panel");
  const tabs = document.querySelectorAll(".tab");
  const showTab = (name) => {
    tabs.forEach((t) => t.setAttribute("aria-selected", t.dataset.tab === name));
    panel.innerHTML = tabContent[name];
  };
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));
  showTab("description");
}

initProduct();
