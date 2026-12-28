/** @jest-environment node */
// Jest runs each test file in its own environment; only the mocked SDK is loaded.
process.env.STRIPE_SECRET_KEY = 'unit-test-only';

jest.mock('stripe', () => jest.fn(() => ({
  paymentIntents: { create: jest.fn(async input => input) },
  refunds: { create: jest.fn(async input => input) },
})));

it.each([['USD', 12.99, 1299], ['JPY', 500, 500]] as const)(
  'sends and displays the same %s amount on payment and refund',
  async (currency, amount, minor) => {
    const { createPaymentIntent, createRefund, formatStripeAmount, stripe } = await import('@/lib/stripe');
    await createPaymentIntent({ orderId: 'order', amount, currency });
    expect(stripe!.paymentIntents.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ amount: minor, currency: currency.toLowerCase() }), undefined,
    );
    await createRefund({ paymentIntentId: 'intent', amount, currency });
    expect(stripe!.refunds.create).toHaveBeenLastCalledWith(expect.objectContaining({ amount: minor }), undefined);
    expect(formatStripeAmount(minor, currency)).toContain(String(amount));
  },
);

it.each([['JPY', 500.5], ['USD', 12.999], ['XYZ', 1], ['USD', 0], ['USD', Number.MAX_SAFE_INTEGER]] as const)(
  'rejects invalid %s amount %s before contacting Stripe', async (currency, amount) => {
    const { createPaymentIntent, stripe } = await import('@/lib/stripe');
    jest.clearAllMocks();
    const result = await createPaymentIntent({ orderId: 'order', amount, currency });
    expect(result.success).toBe(false);
    expect(stripe!.paymentIntents.create).not.toHaveBeenCalled();
  },
);

it('does not open new KRW payments for a historical currency', async () => {
  const { createPaymentIntent } = await import('@/lib/stripe');
  expect((await createPaymentIntent({ orderId: 'old', amount: 100, currency: 'KRW' })).success).toBe(false);
});
