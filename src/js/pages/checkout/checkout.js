import "../../utils/layout.js";
import { requireCustomer } from "../../services/authService.js";
import {
  deleteAddress,
  getAddressById,
  getAddresses,
  getDefaultAddress,
  saveAddress,
  setDefaultAddress,
} from "../../services/addressService.js";
import { getSelectedCartItems } from "../../services/cartService.js";
import {
  calculateCheckoutPricing,
  getCheckoutState,
  PAYMENT_METHODS,
  SHIPPING_METHODS,
  updateCheckoutState,
} from "../../services/checkoutService.js";
import { placeOrder } from "../../services/orderService.js";
import { getVouchers, validateVoucher } from "../../services/voucherService.js";
import { routes } from "../../utils/routes.js";
import AddressCard from "../../components/checkout/AddressCard.js";
import AddressForm from "../../components/checkout/AddressForm.js";
import CheckoutItem from "../../components/checkout/CheckoutItem.js";
import ShippingOption from "../../components/checkout/ShippingOption.js";
import PaymentOption from "../../components/checkout/PaymentOption.js";
import OrderSummary from "../../components/checkout/OrderSummary.js";

const session = requireCustomer();
const contentEl = document.getElementById("checkout-content");
const backCartLink = document.getElementById("back-to-cart-link");
if (backCartLink) backCartLink.href = routes.cart();

let showAddressForm = false;
let editingAddressId = null;
let addressDraft = null;
let addressFieldErrors = {};
let addressFormError = "";
let addressSuccessMessage = "";
let voucherError = "";
let isSubmitting = false;

async function ensureSelectedAddress(state) {
  const addresses = await getAddresses();
  if (!addresses.length) return null;
  if (state.addressId) {
    const found = await getAddressById(state.addressId);
    if (found) return found.id;
  }
  const def = await getDefaultAddress();
  if (def) {
    updateCheckoutState({ addressId: def.id });
    return def.id;
  }
  return null;
}

async function renderCheckout() {
  try {
    const selectedItems = await getSelectedCartItems();

    if (!selectedItems.length) {
      contentEl.innerHTML = `
        <div class="empty-state">
          <h2>No items selected for checkout</h2>
          <p class="muted">Select at least one item in your shopping cart to continue.</p>
          <a href="${routes.cart()}" class="btn btn-primary">Return to Cart</a>
        </div>`;
      return;
    }

    const state = getCheckoutState();
    const [activeAddressId, addresses, vouchers] = await Promise.all([
      ensureSelectedAddress(state),
      getAddresses(),
      getVouchers(),
    ]);
    const pricing = await calculateCheckoutPricing(
      selectedItems,
      state.shippingMethod,
      state.voucherCode
    );

    const editingAddress = editingAddressId ? await getAddressById(editingAddressId) : null;
    const formModel = addressDraft || editingAddress;
    const addressSectionBody =
      showAddressForm || addresses.length === 0
        ? AddressForm(formModel, {
            fieldErrors: addressFieldErrors,
            formError: addressFormError,
          })
        : `<div class="address-list">
             ${addresses
               .map((a) => AddressCard(a, { selected: a.id === activeAddressId }))
               .join("")}
           </div>`;

    contentEl.innerHTML = `
      <div class="checkout-layout">
        <div class="checkout-main">
          <section class="checkout-section" aria-label="Delivery address">
            <div class="checkout-section-head">
              <h2>1. Delivery Address</h2>
              ${
                !showAddressForm && addresses.length > 0
                  ? `<button type="button" class="btn btn-soft btn-sm" id="add-address-btn">+ Add new address</button>`
                  : ""
              }
            </div>
            ${
              addressSuccessMessage
                ? `<div class="form-success" role="status">${addressSuccessMessage}</div>`
                : ""
            }
            ${addressSectionBody}
          </section>

          <section class="checkout-section" aria-label="Order items">
            <div class="checkout-section-head">
              <h2>2. Order Items (${selectedItems.length})</h2>
              <a href="${routes.cart()}" class="link-btn small">Edit in cart</a>
            </div>
            <div class="checkout-items-list">
              ${selectedItems.map(CheckoutItem).join("")}
            </div>
          </section>

          <section class="checkout-section" aria-label="Shipping method">
            <div class="checkout-section-head">
              <h2>3. Shipping Method</h2>
            </div>
            <div class="choice-list">
              ${SHIPPING_METHODS.map((m) =>
                ShippingOption(m, { selected: m.id === state.shippingMethod })
              ).join("")}
            </div>
          </section>

          <section class="checkout-section" aria-label="Payment method">
            <div class="checkout-section-head">
              <h2>4. Payment Method</h2>
            </div>
            <div class="choice-list choice-grid-2">
              ${PAYMENT_METHODS.map((m) =>
                PaymentOption(m, { selected: m.id === state.paymentMethod })
              ).join("")}
            </div>
          </section>
        </div>

        <aside class="summary-sticky">
          ${OrderSummary(pricing, { voucherError, vouchers })}
        </aside>
      </div>`;
  } catch (err) {
    contentEl.innerHTML = `
      <div class="empty-state">
        <h2>Unable to load checkout</h2>
        <p class="muted">${err.message}</p>
        <a href="${routes.cart()}" class="btn btn-primary">Return to Cart</a>
      </div>`;
  }
}

if (session) {
  contentEl?.addEventListener("change", async (e) => {
    if (e.target.name === "deliveryAddress") {
      addressSuccessMessage = "";
      updateCheckoutState({ addressId: e.target.value });
      await renderCheckout();
      return;
    }

    if (e.target.name === "shippingMethod") {
      updateCheckoutState({ shippingMethod: e.target.value });
      await renderCheckout();
      return;
    }

    if (e.target.name === "paymentMethod") {
      updateCheckoutState({ paymentMethod: e.target.value });
      await renderCheckout();
    }
  });

  contentEl?.addEventListener("click", async (e) => {
    if (e.target.closest("#add-address-btn")) {
      showAddressForm = true;
      editingAddressId = null;
      addressDraft = null;
      addressFieldErrors = {};
      addressFormError = "";
      addressSuccessMessage = "";
      await renderCheckout();
      return;
    }

    if (e.target.closest("#cancel-address-form")) {
      showAddressForm = false;
      editingAddressId = null;
      addressDraft = null;
      addressFieldErrors = {};
      addressFormError = "";
      await renderCheckout();
      return;
    }

    const editBtn = e.target.closest("[data-edit-address]");
    if (editBtn) {
      editingAddressId = editBtn.dataset.editAddress;
      addressDraft = null;
      addressFieldErrors = {};
      addressFormError = "";
      addressSuccessMessage = "";
      showAddressForm = true;
      await renderCheckout();
      return;
    }

    const defaultBtn = e.target.closest("[data-default-address]");
    if (defaultBtn) {
      const id = defaultBtn.dataset.defaultAddress;
      await setDefaultAddress(id);
      updateCheckoutState({ addressId: id });
      addressSuccessMessage = "Default delivery address updated.";
      await renderCheckout();
      return;
    }

    const deleteBtn = e.target.closest("[data-delete-address]");
    if (deleteBtn) {
      const id = deleteBtn.dataset.deleteAddress;
      const remaining = await deleteAddress(id);
      const state = getCheckoutState();
      if (state.addressId === id) {
        const nextDefault = await getDefaultAddress();
        updateCheckoutState({ addressId: nextDefault ? nextDefault.id : null });
      }
      addressSuccessMessage = remaining.length
        ? "Address deleted."
        : "Address deleted. Please add a delivery address.";
      await renderCheckout();
      return;
    }

    const hintChip = e.target.closest("[data-voucher-pick]");
    if (hintChip) {
      const input = document.getElementById("voucher-code-input");
      if (input) input.value = hintChip.dataset.voucherPick;
      return;
    }

    if (e.target.closest("#apply-voucher-btn")) {
      const input = document.getElementById("voucher-code-input");
      const code = (input?.value || "").trim().toUpperCase();
      const selectedItems = await getSelectedCartItems();
      const state = getCheckoutState();
      const pricing = await calculateCheckoutPricing(selectedItems, state.shippingMethod, "");
      const check = await validateVoucher(
        code,
        pricing.merchandiseSubtotal,
        pricing.shippingFee,
        selectedItems.some((i) => i.hasDiscount)
      );

      if (!check.valid) {
        voucherError = check.reason;
        await renderCheckout();
        return;
      }

      voucherError = "";
      updateCheckoutState({ voucherCode: check.voucher.code });
      await renderCheckout();
      return;
    }

    if (e.target.closest("#remove-voucher-btn")) {
      voucherError = "";
      updateCheckoutState({ voucherCode: "" });
      await renderCheckout();
      return;
    }

    const placeBtn = e.target.closest("#place-order-btn");
    if (placeBtn) {
      if (isSubmitting) return;
      isSubmitting = true;
      placeBtn.disabled = true;

      try {
        const state = getCheckoutState();
        const addressId = await ensureSelectedAddress(state);
        const result = await placeOrder({
          addressId,
          shippingMethod: state.shippingMethod,
          paymentMethod: state.paymentMethod,
          voucherCode: state.voucherCode,
        });

        if (!result.ok) {
          isSubmitting = false;
          placeBtn.disabled = false;
          const errEl = document.getElementById("checkout-errors");
          if (errEl) {
            errEl.innerHTML = result.errors.join("<br>");
            errEl.hidden = false;
          }
          return;
        }

        location.href = routes.orderConfirmation(result.order.id);
      } catch (err) {
        isSubmitting = false;
        placeBtn.disabled = false;
        const errEl = document.getElementById("checkout-errors");
        if (errEl) {
          errEl.textContent = err.message;
          errEl.hidden = false;
        }
      }
    }
  });

  contentEl?.addEventListener("submit", async (e) => {
    if (e.target.id !== "address-form") return;
    e.preventDefault();

    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    payload.isDefault = fd.get("isDefault") === "on";

    try {
      const res = await saveAddress(payload);
      if (!res.ok) {
        addressDraft = payload;
        addressFieldErrors = res.fieldErrors || {};
        addressFormError =
          res.fieldErrors && Object.keys(res.fieldErrors).length
            ? "Please fix the highlighted fields above."
            : res.errors.join(" ");
        await renderCheckout();
        return;
      }

      showAddressForm = false;
      editingAddressId = null;
      addressDraft = null;
      addressFieldErrors = {};
      addressFormError = "";
      addressSuccessMessage = "Delivery address saved and selected.";
      updateCheckoutState({ addressId: res.address.id });
      await renderCheckout();
    } catch (err) {
      addressDraft = payload;
      addressFormError = err.message;
      await renderCheckout();
    }
  });

  renderCheckout();
}
