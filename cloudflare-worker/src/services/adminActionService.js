import { signPayload, verifySignedPayload } from "./adminAuthService.js";
import { executeConfirmedStockAdjustment } from "./adminInventoryService.js";

export const ALLOWED_ADMIN_ACTIONS = new Set([
  "inventory.increase",
  "inventory.decrease",
  "inventory.set",
]);

const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes
const usedConfirmations = new Set();

export async function createPendingConfirmation(env, adminId, proposal) {
  if (!ALLOWED_ADMIN_ACTIONS.has(proposal?.action)) {
    throw new Error("Action is not in the permitted allowlist.");
  }

  const jti = `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const exp = Date.now() + CONFIRMATION_TTL_MS;

  const confirmationToken = await signPayload(
    {
      jti,
      adminId: String(adminId),
      action: proposal.action,
      productId: String(proposal.productId),
      productName: proposal.productName,
      expectedStock: proposal.expectedStock,
      quantity: proposal.quantity,
      newStock: proposal.newStock,
      reason: proposal.reason,
      exp,
    },
    env
  );

  return {
    confirmationToken,
    expiresAt: new Date(exp).toISOString(),
    action: proposal.action,
    productId: proposal.productId,
    productName: proposal.productName,
    currentStock: proposal.expectedStock,
    delta: proposal.delta,
    newStock: proposal.newStock,
  };
}

export async function confirmAndExecuteAction(env, adminId, confirmationToken) {
  const payload = await verifySignedPayload(confirmationToken, env);
  if (!payload || !payload.jti) {
    return { ok: false, status: 400, error: "Confirmation has expired or is invalid." };
  }

  if (String(payload.adminId) !== String(adminId)) {
    return { ok: false, status: 403, error: "This confirmation belongs to a different administrator." };
  }

  if (usedConfirmations.has(payload.jti)) {
    return { ok: false, status: 409, error: "This confirmation has already been used." };
  }

  // Persistent replay check against auditLogs across Worker isolates
  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  if (baseUrl) {
    try {
      const auditRes = await fetch(`${baseUrl}/auditLogs`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (auditRes.ok) {
        const logs = await auditRes.json();
        if (Array.isArray(logs) && logs.some((l) => l?.confirmationId === payload.jti)) {
          usedConfirmations.add(payload.jti);
          return { ok: false, status: 409, error: "This confirmation has already been used." };
        }
      }
    } catch {
      // Non-fatal fallback to in-memory check
    }
  }

  if (!ALLOWED_ADMIN_ACTIONS.has(payload.action)) {
    return { ok: false, status: 403, error: "Requested action is not permitted." };
  }

  const result = await executeConfirmedStockAdjustment(env, {
    confirmationId: payload.jti,
    adminId: String(adminId),
    action: payload.action,
    productId: payload.productId,
    expectedStock: payload.expectedStock,
    quantity: payload.quantity,
    newStock: payload.newStock,
    reason: payload.reason,
  });

  if (result.ok) {
    usedConfirmations.add(payload.jti);
    if (usedConfirmations.size > 500) {
      const first = usedConfirmations.values().next().value;
      usedConfirmations.delete(first);
    }
  }

  return result;
}
