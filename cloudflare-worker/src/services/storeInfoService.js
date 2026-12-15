export const VERIFIED_STORE_INFO = {
  storeName: "Trendora",
  currency: "PHP (₱)",
  shippingMethods: [
    { name: "Standard Delivery", eta: "3–5 business days", fee: 80 },
    { name: "Express Delivery", eta: "1–2 business days", fee: 180 },
  ],
  deliveryRegion: "Philippines (house/unit, street, barangay, city/municipality, province, postal code)",
  sameDayDelivery: false,
  liveCourierTrackingApi: false,
  paymentMethods: [
    "Cash on Delivery (pay in cash when order arrives)",
    "E-Wallet (simulated in demo)",
    "Bank Transfer (simulated in demo)",
    "Card (simulated in demo)",
  ],
  orderStatuses: [
    "Pending",
    "Confirmed",
    "Processing",
    "Shipped",
    "Out for Delivery",
    "Delivered",
    "Cancelled",
    "Failed",
  ],
  orderRules: {
    howToTrack: "Sign in to your customer account and open 'My Orders' from the header or footer to view your order status timeline.",
    cancellationRule:
      "Customers can cancel eligible orders from My Orders / Order Details as long as the status is not Delivered, Cancelled, or Failed. Cancelling restores item stock.",
    chatOrderLookupSupported: false,
  },
  cartAndCheckout: {
    addToCart: "Click 'Add to cart' on a product card or select a variant/quantity on the product page and click 'Add to cart'.",
    cartManagement: "Open the Cart page to check/uncheck items you want to purchase, adjust quantities (up to available stock), or remove items.",
    checkoutSteps:
      "Select desired items in Cart → click Proceed to Checkout → select or add a delivery address → choose shipping and payment methods → optionally apply a voucher → click Place Order.",
  },
  account: {
    registrationAndLogin:
      "Click 'Sign in' in the top navigation to log in, or click 'Register here' on the login page to create a customer account.",
    passwordResetConfigured: false,
    profileEditConfigured: false,
  },
  returnsAndRefunds: {
    policyConfigured: false,
    note: "No formal return window, exchange policy, or automated refund workflow is configured in Trendora yet.",
  },
  restockDatesConfigured: false,
};
