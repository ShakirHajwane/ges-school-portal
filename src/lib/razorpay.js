import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckoutScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector(`script[src="${CHECKOUT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Runs the full real payment flow:
 *  1. Ask our Cloud Function for an order (server computes the trusted amount)
 *  2. Open Razorpay's own hosted Checkout — this is what actually presents
 *     UPI / cards / netbanking / wallets. We never see raw card or UPI PIN
 *     data; Razorpay's checkout.js handles that inside its own secured iframe.
 *  3. On success, ask our Cloud Function to verify the cryptographic
 *     signature before trusting that the payment happened.
 */
export async function payFeeTerm({ termId, studentEmail, studentPhone }) {
  const scriptOk = await loadCheckoutScript();
  if (!scriptOk) {
    throw new Error("Couldn't load the payment gateway. Check your connection and try again.");
  }

  const createOrder = httpsCallable(functions, "createRazorpayOrder");
  const orderResult = await createOrder({ termId });
  const { orderId, amount, currency, keyId, studentName, termLabel } = orderResult.data;

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: keyId,
      order_id: orderId,
      amount,
      currency,
      name: "Gowalkot Education Society",
      description: termLabel ? `Fee payment — ${termLabel}` : "School fee payment",
      image: "/image_fb2539.png",
      prefill: {
        name: studentName,
        email: studentEmail || undefined,
        contact: studentPhone || undefined,
      },
      theme: { color: "#4f46e5" },
      handler: async (response) => {
        try {
          const verify = httpsCallable(functions, "verifyRazorpayPayment");
          const verifyResult = await verify({
            orderId: response.razorpay_order_id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          });
          resolve(verifyResult.data);
        } catch (err) {
          reject(err);
        }
      },
      modal: {
        ondismiss: () => reject(new Error("cancelled")),
      },
    });

    rzp.on("payment.failed", (response) => {
      reject(new Error(response.error?.description || "Payment failed."));
    });

    rzp.open();
  });
}
