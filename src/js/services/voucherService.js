import { api } from "../utils/apiClient.js";
import { getSession } from "./authService.js";

export async function getVouchers() {
  const list = await api.get("/vouchers");
  return Array.isArray(list) ? list : [];
}

export async function markVoucherUsed(code) {
  if (!code) return;
  const upper = String(code).trim().toUpperCase();
  const vouchers = await getVouchers();
  const voucher = vouchers.find((v) => v.code === upper);
  if (!voucher || !voucher.singleUse) return;

  const userId = getSession()?.userId || "guest";
  const usedBy = Array.isArray(voucher.usedBy) ? [...voucher.usedBy] : [];
  if (!usedBy.includes(userId)) {
    usedBy.push(userId);
    await api.patch(`/vouchers/${encodeURIComponent(voucher.id)}`, { usedBy });
  }
}

export async function validateVoucher(
  rawCode,
  subtotal,
  shippingFee = 0,
  hasPromoItems = false,
  now = new Date()
) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) {
    return { valid: false, discount: 0, reason: "Please enter a voucher code." };
  }

  const vouchers = await getVouchers();
  const voucher = vouchers.find((v) => v.code === code);
  if (!voucher) {
    return { valid: false, discount: 0, reason: `Voucher "${code}" does not exist.` };
  }

  const endMs = Date.parse(voucher.expiresAt);
  if (Number.isFinite(endMs) && now.getTime() > endMs) {
    return { valid: false, discount: 0, reason: `Voucher "${code}" has expired.` };
  }

  const userId = getSession()?.userId || "guest";
  if (voucher.singleUse && Array.isArray(voucher.usedBy) && voucher.usedBy.includes(userId)) {
    return { valid: false, discount: 0, reason: `Voucher "${code}" has already been used.` };
  }

  if (!voucher.combinableWithPromos && hasPromoItems) {
    return {
      valid: false,
      discount: 0,
      reason: `Voucher "${code}" cannot be combined with discounted items.`,
    };
  }

  if (subtotal < voucher.minOrder) {
    return {
      valid: false,
      discount: 0,
      reason: `Minimum order of ₱${voucher.minOrder.toLocaleString("en-PH")} is required for ${code}.`,
    };
  }

  let discount = 0;
  if (voucher.type === "percentage") {
    discount = Math.round((subtotal * voucher.value) / 100);
    if (voucher.maxDiscount !== null && voucher.maxDiscount !== undefined) {
      discount = Math.min(discount, voucher.maxDiscount);
    }
  } else if (voucher.type === "fixed") {
    discount = Math.min(subtotal, voucher.value);
  } else if (voucher.type === "free_shipping") {
    discount = Math.max(0, shippingFee);
  }

  return {
    valid: true,
    voucher,
    discount,
    reason: "",
  };
}
