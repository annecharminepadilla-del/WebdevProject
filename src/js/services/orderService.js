import { api } from "../utils/apiClient.js";
import { getAddressById, validateAddress } from "./addressService.js";
import { getSession } from "./authService.js";
import { getSelectedCartItems, removePurchasedItems } from "./cartService.js";
import {
  calculateCheckoutPricing,
  clearCheckoutState,
  getPaymentMethod,
  getShippingMethod,
} from "./checkoutService.js";
import {
  deductStockForOrder,
  restoreStockForOrder,
  validateStockForItems,
} from "./inventoryService.js";
import { markVoucherUsed, validateVoucher } from "./voucherService.js";

export const ORDER_TIMELINE_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
];

export const ORDER_STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  failed: "Failed",
};

export const ALLOWED_STATUS_TRANSITIONS = {
  pending: ["confirmed", "processing", "cancelled", "failed"],
  confirmed: ["processing", "shipped", "cancelled", "failed"],
  processing: ["shipped", "out_for_delivery", "cancelled", "failed"],
  shipped: ["out_for_delivery", "delivered", "failed"],
  out_for_delivery: ["delivered", "failed"],
  delivered: [],
  cancelled: [],
  failed: [],
};

export async function getOrders({ customerId = null } = {}) {
  const list = await api.get("/orders");
  if (!Array.isArray(list)) return [];
  const filtered = customerId
    ? list.filter((o) => o.customerId === customerId)
    : list;
  return [...filtered].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function getOrderById(idOrNumber) {
  if (!idOrNumber) return null;
  const orders = await getOrders();
  return (
    orders.find(
      (o) =>
        o.id === idOrNumber ||
        o._id === idOrNumber ||
        o.orderNumber.toLowerCase() === String(idOrNumber).toLowerCase()
    ) || null
  );
}

function nextOrderNumber(existingOrders, now) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const seq = String(existingOrders.length + 1).padStart(4, "0");
  return `TRD-${y}${m}${d}-${seq}`;
}

export async function validateOrderPlacement({
  addressId,
  shippingMethod,
  paymentMethod,
  voucherCode,
}) {
  const errors = [];
  const selectedItems = await getSelectedCartItems();

  if (!selectedItems.length) {
    errors.push("Please select at least one item in your cart before placing an order.");
  }

  const address = addressId ? await getAddressById(addressId) : null;
  if (!address) {
    errors.push("Please select or add a delivery address.");
  } else {
    const addrCheck = validateAddress(address);
    if (!addrCheck.valid) errors.push(...addrCheck.errors);
  }

  if (!shippingMethod || !getShippingMethod(shippingMethod)) {
    errors.push("Please select a shipping method.");
  }

  if (!paymentMethod || !getPaymentMethod(paymentMethod)) {
    errors.push("Please select a payment method.");
  }

  const stockCheck = await validateStockForItems(selectedItems);
  if (!stockCheck.valid) {
    errors.push(...stockCheck.errors);
  }

  const pricing = await calculateCheckoutPricing(selectedItems, shippingMethod, voucherCode);
  if (voucherCode) {
    const voucherCheck = await validateVoucher(
      voucherCode,
      pricing.merchandiseSubtotal,
      pricing.shippingFee,
      selectedItems.some((i) => i.hasDiscount)
    );
    if (!voucherCheck.valid) {
      errors.push(voucherCheck.reason);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    selectedItems,
    address,
    pricing,
  };
}

export async function placeOrder({ addressId, shippingMethod, paymentMethod, voucherCode }) {
  const validation = await validateOrderPlacement({
    addressId,
    shippingMethod,
    paymentMethod,
    voucherCode,
  });

  if (!validation.valid) {
    return { ok: false, errors: validation.errors };
  }

  const deductResult = await deductStockForOrder(validation.selectedItems);
  if (!deductResult.ok) {
    return { ok: false, errors: deductResult.errors };
  }

  const now = new Date();
  const session = getSession();
  const existingOrders = await api.get("/orders");
  const orderId = `ord_${String(existingOrders.length + 1).padStart(3, "0")}_${now.getTime().toString(36)}`;
  const orderNumber = nextOrderNumber(existingOrders, now);

  const order = {
    id: orderId,
    _id: orderId,
    orderNumber,
    createdAt: now.toISOString(),
    status: "pending",
    stockRestored: false,
    customerId: session?.userId || null,
    customerName: session?.fullName || validation.address.recipient,
    customerEmail: session?.email || "",
    items: validation.selectedItems.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      name: item.name,
      brand: item.brand,
      image: item.image,
      attributes: { ...item.attributes },
      unitPrice: item.unitPrice,
      originalPrice: item.originalPrice,
      discountPercent: item.discountPercent,
      quantity: item.qty,
      subtotal: item.unitPrice * item.qty,
    })),
    address: {
      recipient: validation.address.recipient,
      contactNumber: validation.address.contactNumber,
      houseNumber: validation.address.houseNumber,
      street: validation.address.street,
      barangay: validation.address.barangay,
      city: validation.address.city,
      province: validation.address.province,
      postalCode: validation.address.postalCode,
      country: validation.address.country,
    },
    shipping: {
      method: validation.pricing.shippingMethod.id,
      label: validation.pricing.shippingMethod.name,
      eta: validation.pricing.shippingMethod.eta,
      fee: validation.pricing.shippingFee,
    },
    payment: {
      method: paymentMethod,
      label: getPaymentMethod(paymentMethod).name,
      status: "unpaid",
      simulated: true,
    },
    voucher: validation.pricing.voucherCode
      ? {
          code: validation.pricing.voucherCode,
          discount: validation.pricing.voucherDiscount,
        }
      : null,
    pricing: {
      subtotal: validation.pricing.merchandiseSubtotal,
      shippingFee: validation.pricing.shippingFee,
      discount: validation.pricing.voucherDiscount,
      promoSavings: validation.pricing.promoSavings,
      total: validation.pricing.finalTotal,
    },
  };

  const created = await api.post("/orders", order);
  if (created.voucher?.code) {
    await markVoucherUsed(created.voucher.code);
  }
  await removePurchasedItems(validation.selectedItems.map((i) => i.key));
  clearCheckoutState();

  return { ok: true, order: created };
}

export function canCancelOrder(order) {
  return Boolean(order && !["delivered", "cancelled", "failed"].includes(order.status));
}

export async function cancelOrder(orderId) {
  const current = await getOrderById(orderId);
  if (!current) return { ok: false, error: "Order not found." };

  if (!canCancelOrder(current)) {
    return { ok: false, error: "This order can no longer be cancelled." };
  }

  let stockRestored = Boolean(current.stockRestored);
  if (!stockRestored) {
    const restored = await restoreStockForOrder(current);
    if (restored.ok) stockRestored = true;
  }

  const updated = await api.patch(`/orders/${encodeURIComponent(current.id)}`, {
    status: "cancelled",
    stockRestored,
  });
  return { ok: true, order: updated };
}

export async function updateOrderStatus(orderId, nextStatus) {
  const current = await getOrderById(orderId);
  if (!current) return { ok: false, error: "Order not found." };

  if (current.status === nextStatus) {
    return { ok: true, order: current };
  }

  const allowed = ALLOWED_STATUS_TRANSITIONS[current.status] || [];
  if (!allowed.includes(nextStatus)) {
    return {
      ok: false,
      error: `Cannot change status from "${ORDER_STATUS_LABELS[current.status] || current.status}" to "${ORDER_STATUS_LABELS[nextStatus] || nextStatus}".`,
    };
  }

  if (nextStatus === "cancelled") {
    return cancelOrder(orderId);
  }

  const updated = await api.patch(`/orders/${encodeURIComponent(current.id)}`, {
    status: nextStatus,
  });
  return { ok: true, order: updated };
}
