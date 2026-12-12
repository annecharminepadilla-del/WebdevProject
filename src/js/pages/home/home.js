import "../../utils/layout.js";
import { getActiveProducts } from "../../services/productService.js";
import { features, promos, brands, categoryImages, heroSlides, popularCategory } from "../../mocks/homepage.js";
import { mount } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import SectionHeader from "../../components/common/SectionHeader.js";
import CategoryCard from "../../components/common/CategoryCard.js";
import ProductGrid from "../../components/product/ProductGrid.js";
import BrandCard from "../../components/common/BrandCard.js";
import FilterTabs from "../../components/common/FilterTabs.js";
import PromoCard from "../../components/common/PromoCard.js";
import FeatureCard from "../../components/common/FeatureCard.js";

async function initHome() {
  let products = [];
  try {
    products = await getActiveProducts();
  } catch (err) {
    mount(
      "recommended-grid",
      `<div class="empty-state"><h3>Unable to load products</h3><p class="muted">${err.message}</p></div>`
    );
    return;
  }

  const categoryNames = [...new Set(products.map((p) => p.category))];
  const categories = categoryNames.map((name) => ({
    name,
    count: products.filter((p) => p.category === name).length,
    image: categoryImages[name],
  }));

  const byRating = (list) => [...list].sort((a, b) => b.rating - a.rating);
  const newest = [...products].sort((a, b) => Number(b.id) - Number(a.id));

  const recommended = byRating(products).slice(0, 4);
  const popular = byRating(products.filter((p) => p.category === popularCategory)).slice(0, 4);
  const getNewArrivals = (category) =>
    (category === "All" ? newest : newest.filter((p) => p.category === category)).slice(0, 8);

  mount("category-head", SectionHeader({ title: "Explore our categories", subtitle: "Browse by what you need", link: { href: routes.shop(), label: "View all" } }));
  mount("category-grid", categories.map(CategoryCard).join(""));

  mount("recommended-head", SectionHeader({ title: "Recommended for you", subtitle: "Top-rated picks from our customers", link: { href: routes.shop({ sort: "rating" }), label: "View all" } }));
  mount("recommended-grid", ProductGrid(recommended));

  mount("brands-head", SectionHeader({ title: "Shop by brand", subtitle: "Find your favorites" }));
  mount("brand-grid", brands.map(BrandCard).join(""));

  mount("arrivals-head", SectionHeader({ title: "New arrivals", subtitle: "Just added to the store", link: { href: routes.shop(), label: "View all" } }));
  mount("arrivals-tabs", FilterTabs(["All", ...categoryNames]));
  mount("arrivals-grid", ProductGrid(getNewArrivals("All")));

  mount("promo-grid", promos.map(PromoCard).join(""));

  mount("popular-head", SectionHeader({ title: `Popular in ${popularCategory}`, subtitle: "Customer favorites", link: { href: routes.shop({ category: popularCategory }), label: "View all" } }));
  mount("popular-grid", ProductGrid(popular));

  mount("why-head", SectionHeader({ title: "Why shop with us?", subtitle: "What you can count on with every order" }));
  mount("features", features.map(FeatureCard).join(""));

  const arrivalsTabs = document.getElementById("arrivals-tabs");
  const arrivalsGrid = document.getElementById("arrivals-grid");

  arrivalsTabs?.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-filter]");
    if (!tab || tab.getAttribute("aria-pressed") === "true") return;

    arrivalsTabs.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    tab.setAttribute("aria-pressed", "true");
    arrivalsGrid.innerHTML = ProductGrid(getNewArrivals(tab.dataset.filter));
  });
}

initHome();

// ---- Hero image slider ----------------------------------------------------
function initHeroSlider() {
  const slider = document.getElementById("hero-slider");
  const slidesEl = document.getElementById("hero-slides");
  const dotsEl = document.getElementById("hero-dots");
  if (!slider || !slidesEl || !dotsEl || !heroSlides.length) return;

  slidesEl.innerHTML = heroSlides
    .map(
      (slide, i) => `
        <div class="hero-slide ${i === 0 ? "active" : ""}">
          <img src="${slide.image}" alt="${slide.alt}" width="1200" height="675" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
        </div>`
    )
    .join("");

  if (heroSlides.length <= 1) return;

  dotsEl.innerHTML = heroSlides
    .map(
      (_, i) =>
        `<button type="button" class="hero-dot ${i === 0 ? "active" : ""}" role="tab" aria-selected="${i === 0}" aria-label="Slide ${i + 1}" data-slide="${i}"></button>`
    )
    .join("");

  let current = 0;
  let timerId = null;
  const slideNodes = [...slidesEl.querySelectorAll(".hero-slide")];
  const dotNodes = [...dotsEl.querySelectorAll(".hero-dot")];

  const goTo = (index) => {
    slideNodes[current].classList.remove("active");
    dotNodes[current].classList.remove("active");
    dotNodes[current].setAttribute("aria-selected", "false");

    current = (index + slideNodes.length) % slideNodes.length;
    slideNodes[current].classList.add("active");
    dotNodes[current].classList.add("active");
    dotNodes[current].setAttribute("aria-selected", "true");
  };

  const stop = () => {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  const start = () => {
    stop();
    timerId = setInterval(() => goTo(current + 1), 5000);
  };

  dotsEl.addEventListener("click", (e) => {
    const dot = e.target.closest("[data-slide]");
    if (!dot) return;
    goTo(Number(dot.dataset.slide));
    start();
  });

  slider.addEventListener("mouseenter", stop);
  slider.addEventListener("mouseleave", start);
  window.addEventListener("pagehide", stop, { once: true });

  start();
}

initHeroSlider();