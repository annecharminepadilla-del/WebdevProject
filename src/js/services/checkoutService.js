import { validateVoucher } from "./voucherService.js";

const CHECKOUT_KEY = "trendora_checkout_draft";

export const SHIPPING_METHODS = [
  {
    id: "standard",
    name: "Standard Delivery",
    eta: "3–5 business days",
    fee: 80,
    description: "Reliable everyday delivery to your door.",
  },
  {
    id: "express",
    name: "Express Delivery",
    eta: "1–2 business days",
    fee: 180,
    description: "Priority dispatch and faster courier handling.",
  },
];

export const PAYMENT_METHODS = [
  {
    id: "cash_on_delivery",
    name: "Cash on Delivery",
    description: "Pay in cash when your order arrives.",
  },
  {
    id: "e_wallet",
    name: "E-Wallet",
    description: "Simulated e-wallet selection (no live charge).",
  },
  {
    id: "bank_transfer",
    name: "Bank Transfer",
    description: "Simulated bank transfer selection.",
  },
  {
    id: "card",
    name: "Card",
    description: "Simulated credit/debit card selection.",
  },
];

export function getCheckoutState() {
  const defaults = {
    addressId: null,
    shippingMethod: "standard",
    paymentMethod: "cash_on_delivery",
    voucherCode: "",
  };
  try {
    if (typeof sessionStorage === "undefined") return defaults;
    const raw = sessionStorage.getItem(CHECKOUT_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    return saved && typeof saved === "object" ? { ...defaults, ...saved } : defaults;
  } catch {
    return defaults;
  }
}

export function updateCheckoutState(patch) {
  const next = { ...getCheckoutState(), ...patch };
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function clearCheckoutState() {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(CHECKOUT_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getShippingMethod(id) {
  return SHIPPING_METHODS.find((m) => m.id === id) || SHIPPING_METHODS[0];
}

export function getPaymentMethod(id) {
  return PAYMENT_METHODS.find((m) => m.id === id) || PAYMENT_METHODS[0];
}

/**
 * Centralized pricing and checkout calculation utility.
 */
export async function calculateCheckoutPricing(
  items = [],
  shippingMethodId = "standard",
  voucherCode = ""
) {
  const merchandiseSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const promoSavings = items.reduce((sum, i) => {
    if (i.originalPrice && i.originalPrice > i.unitPrice) {
      return sum + (i.originalPrice - i.unitPrice) * i.qty;
    }
    return sum;
  }, 0);

  const shippingMethod = getShippingMethod(shippingMethodId);
  const baseShippingFee = items.length > 0 ? shippingMethod.fee : 0;
  const hasPromoItems = items.some((i) => i.hasDiscount);

  const voucherResult =
    voucherCode && items.length > 0
      ? await validateVoucher(voucherCode, merchandiseSubtotal, baseShippingFee, hasPromoItems)
      : { valid: false, discount: 0, voucher: null, reason: "" };

  const voucherDiscount = voucherResult.valid ? voucherResult.discount : 0;
  const totalSavings = promoSavings + voucherDiscount;
  const finalTotal = Math.max(0, merchandiseSubtotal + baseShippingFee - voucherDiscount);

  return {
    itemCount: items.length,
    totalUnits: items.reduce((sum, i) => sum + i.qty, 0),
    merchandiseSubtotal,
    promoSavings,
    shippingMethod,
    shippingFee: baseShippingFee,
    voucherCode: voucherResult.valid ? voucherResult.voucher.code : "",
    voucherDiscount,
    voucherResult,
    totalSavings,
    finalTotal,
  };
}
