import { api } from "../utils/apiClient.js";
import { getSession } from "./authService.js";

const REQUIRED_FIELDS = [
  ["recipient", "Recipient full name"],
  ["contactNumber", "Contact number"],
  ["houseNumber", "House / Unit / Building number"],
  ["street", "Street"],
  ["barangay", "Barangay"],
  ["city", "City / Municipality"],
  ["province", "Province"],
  ["postalCode", "Postal code"],
  ["country", "Country"],
];

function isValidPhilippinePhone(raw) {
  const digits = String(raw || "").replace(/[\s\-()]/g, "");
  return /^(09\d{9}|\+?639\d{9})$/.test(digits);
}

export function validateAddress(data) {
  const errors = [];
  const fieldErrors = {};

  for (const [field, label] of REQUIRED_FIELDS) {
    const val = String(data?.[field] || "").trim();
    if (!val) {
      const msg = `${label} is required.`;
      errors.push(msg);
      fieldErrors[field] = msg;
    }
  }

  const phone = String(data?.contactNumber || "").trim();
  if (phone && !isValidPhilippinePhone(phone)) {
    const msg = "Enter a valid Philippine mobile number (e.g. 09171234567 or +639171234567).";
    errors.push(msg);
    fieldErrors.contactNumber = msg;
  }

  return {
    valid: errors.length === 0,
    errors,
    fieldErrors,
  };
}

function getCurrentUserId() {
  return getSession()?.userId || "usr_cust_1";
}

export async function getAddresses() {
  const userId = getCurrentUserId();
  const all = await api.get("/addresses");
  if (!Array.isArray(all)) return [];
  const mine = all.filter((a) => !a.userId || a.userId === userId);
  return mine;
}

export async function getAddressById(id) {
  if (!id) return null;
  try {
    return await api.get(`/addresses/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

export async function getDefaultAddress() {
  const list = await getAddresses();
  return list.find((a) => a.isDefault) || list[0] || null;
}

export async function saveAddress(data) {
  const userId = getCurrentUserId();
  const isEdit = Boolean(String(data?.id || "").trim());
  const normalized = {
    id: String(data?.id || "").trim() || `addr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId,
    recipient: String(data?.recipient || "").trim(),
    contactNumber: String(data?.contactNumber || "").trim(),
    houseNumber: String(data?.houseNumber || "").trim(),
    street: String(data?.street || "").trim(),
    barangay: String(data?.barangay || "").trim(),
    city: String(data?.city || "").trim(),
    province: String(data?.province || "").trim(),
    postalCode: String(data?.postalCode || "").trim(),
    country: String(data?.country || "Philippines").trim() || "Philippines",
    isDefault: Boolean(data?.isDefault),
  };

  const validation = validateAddress(normalized);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors, fieldErrors: validation.fieldErrors };
  }

  const list = await getAddresses();
  if (list.length === 0) normalized.isDefault = true;

  if (normalized.isDefault) {
    await Promise.all(
      list
        .filter((a) => a.isDefault && a.id !== normalized.id)
        .map((a) => api.patch(`/addresses/${encodeURIComponent(a.id)}`, { isDefault: false }))
    );
  }

  const saved = isEdit
    ? await api.put(`/addresses/${encodeURIComponent(normalized.id)}`, normalized)
    : await api.post("/addresses", normalized);

  return { ok: true, address: saved };
}

export async function setDefaultAddress(id) {
  const list = await getAddresses();
  await Promise.all(
    list.map((a) =>
      api.patch(`/addresses/${encodeURIComponent(a.id)}`, { isDefault: a.id === id })
    )
  );
  return getAddresses();
}

export async function deleteAddress(id) {
  await api.delete(`/addresses/${encodeURIComponent(id)}`);
  const remaining = await getAddresses();
  if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
    await api.patch(`/addresses/${encodeURIComponent(remaining[0].id)}`, { isDefault: true });
    remaining[0].isDefault = true;
  }
  return remaining;
}

export function formatAddressLine(addr) {
  if (!addr) return "";
  return [
    `${addr.houseNumber} ${addr.street}`.trim(),
    addr.barangay,
    addr.city,
    addr.province,
    addr.postalCode,
    addr.country,
  ]
    .filter(Boolean)
    .join(", ");
}
