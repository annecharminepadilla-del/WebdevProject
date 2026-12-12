import { formatPrice } from "../../utils/utils.js";

export default function VoucherInput({
  appliedCode = "",
  discount = 0,
  error = "",
  vouchers = [],
} = {}) {
  const hints = vouchers
    .filter((v) => v.code !== "EXPIRED50" && v.isActive !== false)
    .map((v) => `<span class="voucher-hint-chip" data-voucher-pick="${v.code}">${v.code}</span>`)
    .join("");

  return `
    <div class="voucher-box">
      <div class="voucher-input-row">
        <input type="text" id="voucher-code-input" class="input" value="${appliedCode}" placeholder="Enter voucher code" aria-label="Voucher code">
        ${
          appliedCode
            ? `<button type="button" id="remove-voucher-btn" class="btn btn-soft btn-sm">Remove</button>`
            : `<button type="button" id="apply-voucher-btn" class="btn btn-primary btn-sm">Apply</button>`
        }
      </div>
      ${
        appliedCode && discount > 0
          ? `<p class="small text-primary voucher-applied-msg">
               Applied voucher: <strong>${appliedCode}</strong><br>
               You saved ${formatPrice(discount)}!
             </p>`
          : ""
      }
      ${error ? `<p class="small text-coral voucher-error-msg">${error}</p>` : ""}
      <div class="voucher-hints">
        <span class="muted small">Codes:</span>
        ${hints}
      </div>
    </div>`;
}
