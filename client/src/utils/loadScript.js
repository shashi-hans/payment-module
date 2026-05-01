const RAZORPAY_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

let promise = null;

export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR: no window'));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (promise) return promise;

  promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_SRC;
    script.async = true;
    script.onload = () => resolve(window.Razorpay);
    script.onerror = () => {
      promise = null;
      reject(new Error('Failed to load Razorpay checkout script'));
    };
    document.head.appendChild(script);
  });

  return promise;
}
