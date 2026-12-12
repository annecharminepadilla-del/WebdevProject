import "../../utils/layout.js";
import {
  getCartWithDetails,
  removeCartItem,
  toggleCartItem,
  toggleSelectAll,
  updateCartQty,
} from "../../services/cartService.js";
import { calculateCheckoutPricing, getCheckoutState } from "../../services/checkoutService.js";
import { icon } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import CartItem from "../../components/cart/CartItem.js";
import CartSummary from "../../components/cart/CartSummary.js";

const contentEl = document.getElementById("cart-content");
const subtitleEl = document.getElementById("cart-subtitle");
const continueLink = document.getElementById("continue-shopping-link");
if (continueLink) continueLink.href = routes.shop();

async function renderCart() {
  try {
    const items = await getCartWithDetails();
    const eligible = items.filter((i) => !i.outOfStock);
    const selected = eligible.filter((i) => i.selected);
    const totalUnits = items.reduce((sum, i) => sum + i.qty, 0);

    if (subtitleEl) {
      subtitleEl.textContent = items.length
        ? `${items.length} ${items.length === 1 ? "item" : "items"} (${totalUnits} total units) in your cart`
        : "Your cart is currently empty";
    }

    if (!items.length) {
      contentEl.innerHTML = `
        <div class="empty-state">
          <span class="empty-cart-icon">${icon("cart", 28)}</span>
          <h2>Your cart is waiting for something good.</h2>
          <p class="muted">Browse our latest gadgets, clothing, footwear, and gaming gear.</p>
          <a href="${routes.shop()}" class="btn btn-primary">Continue Shopping</a>
        </div>`;
      return;
    }

    const checkoutState = getCheckoutState();
    const pricing = await calculateCheckoutPricing(
      selected,
      checkoutState.shippingMethod,
      checkoutState.voucherCode
    );
    const allSelected = eligible.length > 0 && selected.length === eligible.length;
    const someSelected = selected.length > 0 && selected.length < eligible.length;

    contentEl.innerHTML = `
      <div class="cart-layout">
        <section class="cart-panel" aria-label="Cart items">
          <div class="cart-toolbar">
            <label class="select-all-label">
              <input type="checkbox" id="select-all-cart" class="cart-checkbox" ${allSelected ? "checked" : ""}>
              <span>Select all (${eligible.length})</span>
            </label>
            <span class="muted small">${selected.length} of ${eligible.length} selected for checkout</span>
          </div>
          <div class="cart-list" id="cart-list">
            ${items.map(CartItem).join("")}
          </div>
        </section>

        <aside class="summary-sticky" id="cart-summary">
          ${CartSummary(pricing)}
        </aside>
      </div>`;

    const selectAllEl = document.getElementById("select-all-cart");
    if (selectAllEl) {
      selectAllEl.indeterminate = someSelected;
    }
  } catch (err) {
    contentEl.innerHTML = `
      <div class="empty-state">
        <h2>Unable to load cart</h2>
        <p class="muted">${err.message}</p>
      </div>`;
  }
}

contentEl?.addEventListener("change", async (e) => {
  if (e.target.id === "select-all-cart") {
    await toggleSelectAll(e.target.checked);
    await renderCart();
    return;
  }

  const itemCheck = e.target.closest("[data-select-item]");
  if (itemCheck) {
    await toggleCartItem(itemCheck.dataset.selectItem, itemCheck.checked);
    await renderCart();
  }
});

contentEl?.addEventListener("click", async (e) => {
  const decBtn = e.target.closest("[data-qty-dec]");
  if (decBtn) {
    const key = decBtn.dataset.qtyDec;
    const items = await getCartWithDetails();
    const item = items.find((i) => i.key === key);
    if (item && item.qty > 1) {
      await updateCartQty(key, item.qty - 1);
      await renderCart();
    }
    return;
  }

  const incBtn = e.target.closest("[data-qty-inc]");
  if (incBtn) {
    const key = incBtn.dataset.qtyInc;
    const items = await getCartWithDetails();
    const item = items.find((i) => i.key === key);
    if (item && item.qty < item.availableStock) {
      await updateCartQty(key, item.qty + 1);
      await renderCart();
    }
    return;
  }

  const removeBtn = e.target.closest("[data-remove-item]");
  if (removeBtn) {
    await removeCartItem(removeBtn.dataset.removeItem);
    await renderCart();
    return;
  }

  if (e.target.closest("#proceed-checkout")) {
    const items = await getCartWithDetails();
    const selected = items.filter((i) => i.selected && !i.outOfStock);
    if (!selected.length) return;
    location.href = routes.checkout();
  }
});

renderCart();
