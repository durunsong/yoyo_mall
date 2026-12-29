/**
 * Stripe支付服务配置
 * 处理支付相关的所有操作
 */

import Stripe from 'stripe';
import type { OrderStatus } from '@prisma/client';
import { fromStripeMinorUnits, isCheckoutAmount, isStripeAmount, toStripeMinorUnits } from '@/lib/payments/stripe-transition';

// 配置缺失时延迟到支付动作返回错误，避免构建阶段加载 API 路由就失败。
export const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-02-24.acacia',
      typescript: true,
    })
  : null;

const STRIPE_NOT_CONFIGURED = '支付服务未配置，请先设置 STRIPE_SECRET_KEY';

// 支付方法映射
export const PAYMENT_METHODS = {
  CREDIT_CARD: 'card',
  APPLE_PAY: 'apple_pay',
  GOOGLE_PAY: 'google_pay',
} as const;

export { SUPPORTED_CURRENCIES } from '@/lib/payments/stripe-transition';

// 创建支付意图
export async function createPaymentIntent({
  amount,
  currency = 'usd',
  orderId,
  customerId,
  metadata = {},
  idempotencyKey,
}: {
  amount: number;
  currency?: string;
  orderId: string;
  customerId?: string;
  metadata?: Record<string, string>;
  idempotencyKey?: string;
}) {
  if (!stripe) {
    return { success: false, error: STRIPE_NOT_CONFIGURED };
  }

  if (!isCheckoutAmount(amount, currency) || amount <= 0) {
    return { success: false, error: '支付币种或金额无效' };
  }
  try {
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: toStripeMinorUnits(amount, currency),
        currency: currency.toLowerCase(),
        customer: customerId,
        metadata: {
          orderId,
          ...metadata,
        },
        automatic_payment_methods: {
          enabled: true,
        },
        // 设置收据邮箱
        ...(customerId && { receipt_email: undefined }), // 会自动使用客户的邮箱
      },
      idempotencyKey ? { idempotencyKey } : undefined,
    );

    return {
      success: true,
      data: {
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        status: paymentIntent.status,
      },
    };
  } catch (error) {
    console.error('创建支付意图失败:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    };
  }
}

// 确认支付
export async function confirmPayment(paymentIntentId: string) {
  if (!stripe) {
    return { success: false, error: STRIPE_NOT_CONFIGURED };
  }

  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    return {
      success: true,
      data: {
        id: paymentIntent.id,
        status: paymentIntent.status,
        amount_received: paymentIntent.amount_received,
        errorCode: paymentIntent.last_payment_error?.code,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        created: paymentIntent.created,
        metadata: paymentIntent.metadata,
        clientSecret: paymentIntent.client_secret,
      },
    };
  } catch (error) {
    console.error('确认支付失败:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    };
  }
}

// 创建退款
export async function createRefund({
  paymentIntentId,
  amount,
  amountInMinorUnits,
  currency = 'USD',
  reason = 'requested_by_customer',
  metadata = {},
  idempotencyKey,
}: {
  paymentIntentId: string;
  amount?: number;
  amountInMinorUnits?: number;
  currency?: string;
  reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
  metadata?: Record<string, string>;
  idempotencyKey?: string;
}) {
  if (!stripe) {
    return { success: false, error: STRIPE_NOT_CONFIGURED };
  }

  if ((amountInMinorUnits !== undefined &&
       (!Number.isSafeInteger(amountInMinorUnits) || amountInMinorUnits <= 0)) ||
      (amount !== undefined && (!isStripeAmount(amount, currency) || amount <= 0))) {
    return { success: false, error: '退款金额无效' };
  }
  try {
    const refund = await stripe.refunds.create(
      {
        payment_intent: paymentIntentId,
        amount:
          amountInMinorUnits ??
          (amount === undefined
            ? undefined
            : toStripeMinorUnits(amount, currency)),
        reason,
        metadata,
      },
      idempotencyKey ? { idempotencyKey } : undefined,
    );

    return {
      success: true,
      data: {
        id: refund.id,
        amount: refund.amount,
        currency: refund.currency,
        status: refund.status,
        created: refund.created,
      },
    };
  } catch (error) {
    console.error('创建退款失败:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    };
  }
}

// 创建或获取Stripe客户
export async function getOrCreateStripeCustomer({
  userId,
  email,
  name,
}: {
  userId: string;
  email: string;
  name?: string;
}) {
  if (!stripe) {
    return { success: false, error: STRIPE_NOT_CONFIGURED };
  }

  try {
    // 首先尝试通过元数据查找现有客户
    const existingCustomers = await stripe.customers.search({
      query: `metadata['userId']:'${userId}'`,
    });

    if (existingCustomers.data.length > 0) {
      return {
        success: true,
        data: existingCustomers.data[0],
      };
    }

    // 如果没有找到，创建新客户
    const customer = await stripe.customers.create({
      email,
      name: name || undefined,
      metadata: {
        userId,
      },
    });

    return {
      success: true,
      data: customer,
    };
  } catch (error) {
    console.error('获取或创建Stripe客户失败:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    };
  }
}

// 验证webhook签名
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string,
) {
  if (!stripe) {
    return { success: false, error: STRIPE_NOT_CONFIGURED };
  }

  try {
    const event = stripe.webhooks.constructEvent(payload, signature, secret);
    return { success: true, data: event };
  } catch (error) {
    console.error('Webhook签名验证失败:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '签名验证失败',
    };
  }
}

// 处理支付状态映射
export function mapStripeStatusToOrderStatus(
  stripeStatus: string,
): OrderStatus {
  const statusMap: Record<string, OrderStatus> = {
    requires_payment_method: 'PENDING',
    requires_confirmation: 'PENDING',
    requires_action: 'PENDING',
    processing: 'PENDING',
    requires_capture: 'CONFIRMED',
    succeeded: 'CONFIRMED',
    canceled: 'CANCELLED',
  };

  return statusMap[stripeStatus] ?? 'PENDING';
}

// 格式化金额显示
export function formatStripeAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(fromStripeMinorUnits(amount, currency));
}
