import { createContext, useContext, useMemo, useState } from 'react';
import { makeApi } from './utils/api.js';

const PaymentContext = createContext(null);

export function PaymentProvider({
  apiBaseUrl,
  fetchOptions,
  theme,
  branding,
  children,
}) {
  // Shared payment state — there's only one checkout open at a time anyway,
  // so a global slot is fine and lets sibling components observe the flow.
  const [state, setState] = useState({ status: 'idle', error: null, order: null });

  const value = useMemo(() => ({
    api: makeApi(apiBaseUrl || '', fetchOptions),
    theme: { color: '#0f172a', backdrop: 'rgba(15,23,42,0.6)', ...(theme || {}) },
    branding: branding || {},
    state,
    setState,
  }), [apiBaseUrl, fetchOptions, theme, branding, state]);

  return <PaymentContext.Provider value={value}>{children}</PaymentContext.Provider>;
}

export function usePaymentContext() {
  const ctx = useContext(PaymentContext);
  if (!ctx) throw new Error('usePayment must be used inside <PaymentProvider>');
  return ctx;
}
