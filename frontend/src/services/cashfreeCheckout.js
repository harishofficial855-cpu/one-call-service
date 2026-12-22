const CASHFREE_SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';
let sdkPromise;

const loadCashfreeSdk = () => {
  if (window.Cashfree) return Promise.resolve();
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CASHFREE_SDK_URL;
      script.async = true;
      script.onload = () => window.Cashfree ? resolve() : reject(new Error('Cashfree checkout did not initialize.'));
      script.onerror = () => reject(new Error('Cashfree checkout could not be loaded.'));
      document.head.appendChild(script);
    }).catch((error) => {
      sdkPromise = null;
      throw error;
    });
  }
  return sdkPromise;
};

export async function openCashfreeCheckout(paymentSessionId, environment = 'sandbox') {
  if (typeof window === 'undefined' || typeof paymentSessionId !== 'string' || !paymentSessionId) {
    throw new Error('A valid Cashfree payment session is required.');
  }
  await loadCashfreeSdk();
  const cashfree = window.Cashfree({ mode: environment === 'production' ? 'production' : 'sandbox' });
  return cashfree.checkout({ paymentSessionId, redirectTarget: '_self' });
}
