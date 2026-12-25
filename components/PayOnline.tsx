// Round 6: checkout moved to its own /checkout page. This shim keeps
// any older import working; new code should import CheckoutForm.
export { default, PENDING_PAYMENT_KEY, type PaidOrder } from "./CheckoutForm";
