const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

// Isolated Node fixture only. The Next server never gets Stripe configuration.
module.exports = function offlineRefund(orderId, userId, currency = 'usd') {
  const segment = new URL(process.env.DATABASE_URL).pathname.match(
    /^\/yoyo_market_(journey|currency|fulfillment)_test$/,
  )?.[1];
  if (process.env.YOYO_L10N_JOURNEY_TEST === '1') {
    const url = new URL(process.env.DATABASE_URL);
    assert.equal(url.hostname, '127.0.0.1');
    assert.equal(url.pathname, '/yoyo_catalog_test');
    assert.equal(process.env.YOYO_CATALOG_TEST, '1');
    assert.equal(process.env.AUTH_URL, 'http://127.0.0.1:35058');
  } else if (segment) {
    assert.equal(new URL(process.env.DATABASE_URL).hostname, '127.0.0.1');
    assert.equal(process.env[`YOYO_MARKET_${segment.toUpperCase()}_TEST`], '1');
  } else if (process.env.YOYO_CONVERSION_TEST === '1') {
    const uri = new URL(process.env.DATABASE_URL);
    assert.equal(uri.hostname, '127.0.0.1');
    assert.equal(uri.pathname, '/yoyo_conversion_test');
  } else if (process.env.YOYO_LANDED_TEST === '1') {
    const uri = new URL(process.env.DATABASE_URL);
    assert.equal(uri.hostname, '127.0.0.1');
    assert.equal(uri.pathname, '/yoyo_landed_test');
  } else assert.equal(process.env.YOYO_VARIANT_TEST, '1');
  assert(!process.env.STRIPE_SECRET_KEY);
  process.env.STRIPE_SECRET_KEY = 'offline-fixture';
  const { stripe } = require('../../src/lib/stripe');
  delete process.env.STRIPE_SECRET_KEY;
  const responses = new Map();
  stripe.refunds.create = async (input, options) => {
    const { operationId } = input.metadata;
    assert.equal(options.idempotencyKey, `refund:${operationId}`);
    assert(!responses.has(operationId));
    const result = {
      ...input,
      currency,
      id: randomUUID(),
      status: 'succeeded',
      created: Math.floor(Date.now() / 1000),
    };
    responses.set(operationId, result);
    return result;
  };
  const {
    requestRefund,
    reconcileRefund,
  } = require('../../src/lib/payments/refund-ledger');
  return async (amount, returnId) => {
    const operationId = randomUUID();
    const balance = await requestRefund(orderId, userId, {
      reason: 'requested_by_customer',
      amount,
      ...(returnId ? { returnId } : {}),
      operationId,
    });
    assert.equal(balance.state, 'SUCCEEDED');
    const refund = responses.get(operationId);
    await reconcileRefund(refund, new Date());
    await reconcileRefund({ ...refund, status: 'pending' }, new Date(0));
    return balance;
  };
};
