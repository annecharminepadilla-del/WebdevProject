import "../../utils/layout.js";
import { getActiveProducts } from "../../services/productService.js";
import ProductCard from "../../components/product/ProductCard.js";

const $ = (id) => document.getElementById(id);
const els = {
  grid: $("product-grid"),
  title: $("shop-title"),
  count: $("result-count"),
  sort: $("sort-select"),
  categories: $("category-filters"),
  range: $("price-range"),
  priceValue: $("price-value"),
  priceMax: $("price-max-label"),
  clear: $("clear-filters"),
  search: document.querySelector(".search input"),
};

const shortPrice = (n) => "₱" + n.toLocaleString("en-PH");

async function initShop() {
  let products = [];
  try {
    products = await getActiveProducts();
  } catch (err) {
    els.grid.innerHTML = `
      <div class="empty-state">
        <h3>Unable to load products</h3>
        <p class="muted">${err.message}</p>
      </div>`;
    return;
  }

  const MAX_PRICE = products.length
    ? Math.ceil(Math.max(...products.map((p) => p.price)) / 100) * 100
    : 10000;
  const categories = [...new Set(products.map((p) => p.category))];

  const params = new URLSearchParams(location.search);
  const defaults = () => ({ q: "", categories: [], maxPrice: MAX_PRICE, minRating: 0, sort: "default" });
  const state = {
    q: params.get("q") || "",
    categories: params.getAll("category"),
    maxPrice: Number(params.get("max")) || MAX_PRICE,
    minRating: Number(params.get("rating")) || 0,
    sort: params.get("sort") || "default",
  };

  els.categories.innerHTML = categories
    .map((c) => {
      const count = products.filter((p) => p.category === c).length;
      return `
        <label class="check">
          <input type="checkbox" name="category" value="${c}"> ${c}
          <span class="count">${count}</span>
        </label>`;
    })
    .join("");

  els.range.max = MAX_PRICE;
  els.priceMax.textContent = shortPrice(MAX_PRICE);

  function syncControls() {
    els.search.value = state.q;
    els.sort.value = state.sort;
    els.range.value = state.maxPrice;
    els.priceValue.textContent = shortPrice(state.maxPrice);
    els.categories.querySelectorAll("input").forEach((i) => (i.checked = state.categories.includes(i.value)));
    document
      .querySelectorAll('input[name="rating"]')
      .forEach((i) => (i.checked = Number(i.value) === state.minRating));
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.q) p.set("q", state.q);
    state.categories.forEach((c) => p.append("category", c));
    if (state.maxPrice < MAX_PRICE) p.set("max", state.maxPrice);
    if (state.minRating) p.set("rating", state.minRating);
    if (state.sort !== "default") p.set("sort", state.sort);
    const qs = p.toString();
    history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
  }

  const sorters = {
    "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price,
    rating: (a, b) => b.rating - a.rating,
    name: (a, b) => a.name.localeCompare(b.name),
  };

  function getFiltered() {
    const q = state.q.trim().toLowerCase();
    const list = products.filter(
      (p) =>
        (!q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)) &&
        (!state.categories.length || state.categories.includes(p.category)) &&
        p.price <= state.maxPrice &&
        p.rating >= state.minRating
    );
    return sorters[state.sort] ? [...list].sort(sorters[state.sort]) : list;
  }

  function render() {
    const list = getFiltered();

    els.title.textContent = state.q
      ? `Results for "${state.q}"`
      : state.categories.length === 1
      ? state.categories[0]
      : "All products";
    els.count.textContent = `${list.length} ${list.length === 1 ? "result" : "results"}`;

    els.grid.innerHTML = list.length
      ? list.map(ProductCard).join("")
      : `<div class="empty-state">
           <h3>No products found</h3>
           <p class="muted">Try adjusting your filters or search term.</p>
         </div>`;

    syncUrl();
  }

  els.categories.addEventListener("change", () => {
    state.categories = [...els.categories.querySelectorAll("input:checked")].map((i) => i.value);
    render();
  });

  els.range.addEventListener("input", () => {
    state.maxPrice = Number(els.range.value);
    els.priceValue.textContent = shortPrice(state.maxPrice);
    render();
  });

  document.querySelectorAll('input[name="rating"]').forEach((input) =>
    input.addEventListener("change", () => {
      state.minRating = Number(input.value);
      render();
    })
  );

  els.sort.addEventListener("change", () => {
    state.sort = els.sort.value;
    render();
  });

  els.clear.addEventListener("click", () => {
    Object.assign(state, defaults());
    syncControls();
    render();
  });

  syncControls();
  render();
}

initShop();
