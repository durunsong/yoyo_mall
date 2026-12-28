export type CheckoutTotalsInput = {
  subtotal: number;
  shipping: number;
  tax: number;
  duty?: number;
  insurance?: number;
  discount?: number;
};

export function roundCurrency(value: number) {
  return Number(value.toFixed(2));
}

export function priceComponent(value: number, currency?: string) {
  return currency === 'JPY' ? Number(value.toFixed(4)) : roundCurrency(value);
}

export function calculateCheckoutTotals(input: CheckoutTotalsInput) {
  const cents = (value: number) => Math.round(Math.max(0, value) * 100);
  const subtotal = cents(input.subtotal);
  const shipping = cents(input.shipping);
  const tax = cents(input.tax);
  const duty = cents(input.duty ?? 0);
  const insurance = cents(input.insurance ?? 0);
  const gross = subtotal + shipping + tax + duty + insurance;
  const discount = Math.min(cents(input.discount ?? 0), gross);
  return {
    subtotal: subtotal / 100, shipping: shipping / 100, tax: tax / 100,
    duty: duty / 100, insurance: insurance / 100,
    discount: discount / 100, total: (gross - discount) / 100,
  };
}
