import "../../utils/layout.js";
import { getActiveProducts } from "../../services/productService.js";
import { dealsCampaign } from "../../mocks/campaigns.js";
import { categoryImages } from "../../mocks/homepage.js";
import {
  categorizePromotions,
  getProductPricing,
  getTimeRemaining,
  sortFeaturedDeals,
} from "../../utils/promotions.js";
import { mount } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import SectionHeader from "../../components/common/SectionHeader.js";
import DealCard from "../../components/common/DealCard.js";
import CategoryCard from "../../components/common/CategoryCard.js";
import FilterTabs from "../../components/common/FilterTabs.js";
import ProductGrid from "../../components/product/ProductGrid.js";
import PromoBanner from "../../components/common/PromoBanner.js";

const asset = (file) => new URL(`../../../assets/images/${file}`, import.meta.url).href;
const pad = (n) => String(n).padStart(2, "0");

let products = [];
try {
  products = await getActiveProducts();
} catch (err) {
  mount(
    "featured-deals-grid",
    `<div class="empty-state"><h3>Unable to load deals</h3><p class="muted">${err.message}</p></div>`
  );
}

// ---- 1. Resolve active promotions using current date/time -----------------
const now = new Date();
const { allActiveDeals, flashDeals, regularDeals, clearanceDeals } = categorizePromotions(
  products,
  now
);
const featuredDeals = sortFeaturedDeals(products, now).slice(0, 3);

// Update hero promotional badge from active deals only
const maxDiscount = allActiveDeals.length
  ? Math.max(...allActiveDeals.map((p) => getProductPricing(p, now).discountPercent))
  : 0;

const heroBadge = document.getElementById("deals-hero-badge");
if (heroBadge) {
  heroBadge.textContent = maxDiscount > 0 ? `UP TO ${maxDiscount}% OFF` : "SPECIAL OFFERS";
}

// ---- 2. Shared live campaign countdown (fixed ISO timestamp) --------------
let countdownTimerId = null;

function stopCampaignCountdown() {
  if (countdownTimerId !== null) {
    clearInterval(countdownTimerId);
    countdownTimerId = null;
  }
}

function renderCampaignCountdown() {
  const container = document.getElementById("campaign-countdown");
  if (!container) return false;

  const remaining = getTimeRemaining(dealsCampaign.endsAt, new Date());
  if (remaining.expired) {
    container.innerHTML = `<span class="campaign-countdown-ended">${dealsCampaign.title} has ended</span>`;
    stopCampaignCountdown();
    return false;
  }

  container.innerHTML = `
    <span class="campaign-countdown-label">${dealsCampaign.title} · ${dealsCampaign.label}</span>
    <div class="campaign-countdown-units">
      <div class="countdown-unit"><strong>${pad(remaining.days)}</strong><span>Days</span></div>
      <div class="countdown-unit"><strong>${pad(remaining.hours)}</strong><span>Hours</span></div>
      <div class="countdown-unit"><strong>${pad(remaining.minutes)}</strong><span>Mins</span></div>
      <div class="countdown-unit"><strong>${pad(remaining.seconds)}</strong><span>Secs</span></div>
    </div>
  `;
  return true;
}

stopCampaignCountdown();
if (renderCampaignCountdown()) {
  countdownTimerId = setInterval(renderCampaignCountdown, 1000);
}
window.addEventListener("pagehide", stopCampaignCountdown, { once: true });

// ---- 3. Featured deals (highest discount first, soonest ending second) ----
const featuredMarkup = featuredDeals.length
  ? featuredDeals
      .map((product, index) => {
        const pricing = getProductPricing(product, now);
        return DealCard(product, {
          featured: index === 0,
          badgeLabel: index === 0 ? `TOP DEAL · ${pricing.discountPercent}% OFF` : undefined,
        });
      })
      .join("")
  : `<div class="empty-state">
       <h3>No active deals right now</h3>
       <p class="muted">Check back soon for new offers or browse the full catalog.</p>
       <a href="${routes.shop()}" class="btn btn-primary btn-sm">Browse shop</a>
     </div>`;

mount(
  "featured-deals-head",
  SectionHeader({
    title: "Featured deals",
    subtitle: "Sorted by highest savings and soonest ending offers",
    link: { href: routes.shop({ sort: "price-asc" }), label: "Shop all" },
  })
);
mount("featured-deals-grid", featuredMarkup);

// ---- 4. Flash deals (active flash_sale promotions only) -------------------
mount(
  "flash-deals-head",
  SectionHeader({
    title: "Flash deals",
    subtitle: flashDeals.length
      ? `${flashDeals.length} limited-window offers live now`
      : "Limited-window offers",
    link: { href: routes.shop({ sort: "price-asc" }), label: "View shop" },
  })
);
mount(
  "flash-deals-grid",
  ProductGrid(flashDeals, {
    emptyTitle: "No flash deals active right now",
    emptyText: "Explore our regular deals and clearance offers below.",
  })
);

// ---- 5. Deal categories (derived from active promotions only) -------------
const activeCategoryNames = [...new Set(allActiveDeals.map((p) => p.category))];
const dealCategories = activeCategoryNames.map((name) => ({
  name,
  count: allActiveDeals.filter((p) => p.category === name).length,
  image: categoryImages[name],
}));

mount(
  "deal-categories-head",
  SectionHeader({
    title: "Shop by deal category",
    subtitle: activeCategoryNames.length
      ? "Categories with active promotions right now"
      : "Browse all store categories",
    link: { href: routes.shop(), label: "Browse all" },
  })
);
mount(
  "deal-categories-grid",
  dealCategories.length
    ? dealCategories.map(CategoryCard).join("")
    : `<div class="empty-state">
         <h3>No active deal categories</h3>
         <p class="muted">All store categories are available in the main shop.</p>
       </div>`
);

// ---- 6. Regular discounted products with delegated category filter --------
const regularCategories = [...new Set(regularDeals.map((p) => p.category))];
const regularTabs = ["All", ...regularCategories];

const getFilteredRegularDeals = (category) =>
  category === "All" ? regularDeals : regularDeals.filter((p) => p.category === category);

mount(
  "discounted-head",
  SectionHeader({
    title: "Discounted products",
    subtitle: regularDeals.length
      ? `${regularDeals.length} regular offers currently active`
      : "Everyday offers on popular picks",
    link: { href: routes.shop({ sort: "price-asc" }), label: "View all in shop" },
  })
);

const filterTabsEl = document.getElementById("deals-filter-tabs");
if (regularDeals.length > 0) {
  mount("deals-filter-tabs", FilterTabs(regularTabs));
} else if (filterTabsEl) {
  filterTabsEl.hidden = true;
}

mount(
  "discounted-grid",
  ProductGrid(getFilteredRegularDeals("All"), {
    emptyTitle: "No regular deals active right now",
    emptyText: "Check our flash deals or browse all products in the shop.",
  })
);

const discountedGrid = document.getElementById("discounted-grid");
if (filterTabsEl && !filterTabsEl.dataset.listenerAttached) {
  filterTabsEl.dataset.listenerAttached = "true";
  filterTabsEl.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-filter]");
    if (!tab || tab.getAttribute("aria-pressed") === "true") return;

    filterTabsEl.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    tab.setAttribute("aria-pressed", "true");
    discountedGrid.innerHTML = ProductGrid(getFilteredRegularDeals(tab.dataset.filter), {
      emptyTitle: "No deals in this category",
      emptyText: "Try another category tab or view all products.",
    });
  });
}

// ---- 7. Clearance deals ---------------------------------------------------
mount(
  "clearance-deals-head",
  SectionHeader({
    title: "Clearance deals",
    subtitle: clearanceDeals.length
      ? `${clearanceDeals.length} markdown items while stock lasts`
      : "Seasonal markdowns",
    link: { href: routes.shop({ sort: "price-asc" }), label: "Shop all" },
  })
);
mount(
  "clearance-deals-grid",
  ProductGrid(clearanceDeals, {
    emptyTitle: "No clearance deals right now",
    emptyText: "Check back later for new markdowns.",
  })
);

// ---- 8. Promotional banners aligned with active categories/deals ----------
const promoBanners = [];

if (activeCategoryNames.includes("Gadgets")) {
  promoBanners.push({
    theme: "banner-coral",
    badge: "Active Offers",
    title: "Gadgets & audio deals",
    text: "Headphones, speakers, and wireless gear with active discounts.",
    cta: "Shop gadgets",
    href: routes.shop({ category: "Gadgets" }),
    image: asset("headphones.png"),
  });
}

if (activeCategoryNames.includes("Footwear") || activeCategoryNames.includes("Clothing")) {
  const targetCategory = activeCategoryNames.includes("Footwear") ? "Footwear" : "Clothing";
  promoBanners.push({
    theme: "banner-purple",
    badge: "Style Savings",
    title: "Apparel & footwear offers",
    text: "Active markdowns on everyday clothing and running shoes.",
    cta: `Shop ${targetCategory.toLowerCase()}`,
    href: routes.shop({ category: targetCategory }),
    image: asset(targetCategory === "Footwear" ? "Shoe.png" : "Polo.png"),
  });
}

promoBanners.push({
  theme: "banner-white",
  badge: "Full Catalog",
  title: "Compare every price",
  text: "Sort all Trendora items by price, rating, or category in the shop.",
  cta: "Open shop",
  href: routes.shop({ sort: "price-asc" }),
  icon: "tag",
});

mount("deals-promo-grid", promoBanners.map(PromoBanner).join(""));
