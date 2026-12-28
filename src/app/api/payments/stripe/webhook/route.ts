import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import Stripe from 'stripe';
import { reconcileCharge, reconcileRefund } from '@/lib/payments/refund-ledger';
import { verifyWebhookSignature } from '@/lib/stripe';
import {
  reconcileStripePayment,
  StripePaymentTransitionError,
} from '@/lib/payments/apply-stripe-transition';

const PAYMENT_INTENT_EVENTS = new Set([
  'payment_intent.succeeded',
  'payment_intent.processing',
  'payment_intent.payment_failed',
  'payment_intent.canceled',
  'payment_intent.requires_action',
  'payment_intent.requires_payment_method',
  'payment_intent.requires_confirmation',
]);

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = (await headers()).get('stripe-signature');
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!signature)
      return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    if (!webhookSecret) {
      return NextResponse.json(
        { error: 'Webhook secret not configured' },
        { status: 500 },
      );
    }

    const verificationResult = verifyWebhookSignature(
      body,
      signature,
      webhookSecret,
    );
    if (!verificationResult.success || !verificationResult.data) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const event = verificationResult.data;
    if (PAYMENT_INTENT_EVENTS.has(event.type)) {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      await reconcileStripePayment({
        paymentIntentId: paymentIntent.id, eventType: event.type,
        stripeStatus: paymentIntent.status, stripeAmountInMinorUnits: paymentIntent.amount,
        stripeCurrency: paymentIntent.currency, metadata: paymentIntent.metadata,
        receivedMinor: paymentIntent.amount_received, lastPaymentError: paymentIntent.last_payment_error?.code,
        eventTime: event.created ? new Date(event.created * 1000) : undefined,
      });
    } else if (event.type === 'charge.refunded') {
      await reconcileCharge(event.data.object as Stripe.Charge);
    } else if (['refund.created', 'refund.updated', 'refund.failed', 'charge.refund.updated'].includes(event.type)) {
      await reconcileRefund(event.data.object as Stripe.Refund, new Date(event.created * 1000));
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Webhook处理失败:', error);
    if (error instanceof StripePaymentTransitionError) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: 500 },
      );
    }
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 },
    );
  }
}
