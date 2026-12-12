import { formatPrice } from "../../utils/utils.js";
import VoucherInput from "./VoucherInput.js";

export default function OrderSummary(
  pricing,
  { showPlaceOrder = true, voucherError = "", vouchers = [] } = {}
) {
  return `
    <div class="summary-card">
      <h2>Checkout Summary</h2>
      <div class="summary-rows">
        <div class="summary-row">
          <span class="muted">Merchandise subtotal (${pricing.totalUnits} ${pricing.totalUnits === 1 ? "item" : "items"})</span>
          <strong>${formatPrice(pricing.merchandiseSubtotal)}</strong>
        </div>
        <div class="summary-row">
          <span class="muted">Shipping fee (${pricing.shippingMethod.name})</span>
          <strong>${formatPrice(pricing.shippingFee)}</strong>
        </div>
        ${
          pricing.voucherDiscount > 0
            ? `<div class="summary-row text-primary">
                 <span>Voucher discount (${pricing.voucherCode})</span>
                 <strong>−${formatPrice(pricing.voucherDiscount)}</strong>
               </div>`
            : ""
        }
        ${
          pricing.totalSavings > 0
            ? `<div class="summary-row text-primary">
                 <span>Total savings</span>
                 <strong>${formatPrice(pricing.totalSavings)}</strong>
               </div>`
            : ""
        }
      </div>

      <hr>

      <div class="summary-total">
        <span>Total Payable</span>
        <strong>${formatPrice(pricing.finalTotal)}</strong>
      </div>

      ${VoucherInput({
        appliedCode: pricing.voucherCode,
        discount: pricing.voucherDiscount,
        error: voucherError,
        vouchers,
      })}

      <div id="checkout-errors" class="form-error" hidden></div>

      ${
        showPlaceOrder
          ? `<button type="button" id="place-order-btn" class="btn btn-primary btn-block btn-lg">
               Place Order
             </button>`
          : ""
      }
    </div>`;
}
