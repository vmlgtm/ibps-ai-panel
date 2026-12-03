import { NextResponse } from 'next/server';
import { fulfillPaidOrder, markOrderFailedIfUnpaid } from '@/lib/payments';
import { verifyWebhookSignature } from '@/lib/razorpay';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    order?: {
      entity?: {
        id?: string;
        amount_paid?: number;
        currency?: string;
      };
    };
    payment?: {
      entity?: {
        id?: string;
        order_id?: string | null;
        amount?: number;
        currency?: string;
      };
    };
  };
}

export async function POST(request: Request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    console.error('RAZORPAY_WEBHOOK_SECRET is not configured.');
    return NextResponse.json(
      { error: 'Webhook secret not configured' },
      { status: 500 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get('x-razorpay-signature') || '';

  if (!verifyWebhookSignature({ rawBody, signature, webhookSecret })) {
    return NextResponse.json(
      { error: 'Invalid webhook signature' },
      { status: 401 }
    );
  }

  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const event = parsed.event;
  const orderEntity = parsed.payload?.order?.entity;
  const paymentEntity = parsed.payload?.payment?.entity;

  if (event === 'payment.failed') {
    const failedOrderId = paymentEntity?.order_id;
    if (typeof failedOrderId === 'string' && failedOrderId.trim()) {
      await markOrderFailedIfUnpaid(failedOrderId.trim());
    }
    return NextResponse.json({ received: true, event });
  }

  if (event !== 'order.paid' && event !== 'payment.captured') {
    return NextResponse.json({ received: true, ignored: true });
  }

  const orderId =
    event === 'order.paid'
      ? orderEntity?.id ?? paymentEntity?.order_id ?? null
      : paymentEntity?.order_id ?? null;
  const paymentId = paymentEntity?.id ?? null;

  if (typeof orderId !== 'string' || !orderId.trim() || typeof paymentId !== 'string' || !paymentId.trim()) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const amount =
    typeof paymentEntity?.amount === 'number'
      ? paymentEntity.amount
      : typeof orderEntity?.amount_paid === 'number'
        ? orderEntity.amount_paid
        : undefined;
  const currency =
    typeof paymentEntity?.currency === 'string'
      ? paymentEntity.currency
      : typeof orderEntity?.currency === 'string'
        ? orderEntity.currency
        : undefined;

  try {
    const result = await fulfillPaidOrder({
      orderId: orderId.trim(),
      paymentId: paymentId.trim(),
      source: 'webhook',
      expectedAmountPaise: amount,
      expectedCurrency: currency,
    });

    if (!result.ok) {
      if (result.reason === 'ORDER_NOT_FOUND') {
        return NextResponse.json({ received: true, ignored: true });
      }
      console.warn('Razorpay webhook order rejected:', {
        orderId,
        paymentId,
        reason: result.reason,
      });
      return NextResponse.json({ received: true, rejected: result.reason });
    }

    return NextResponse.json({
      received: true,
      fulfilled: !result.alreadyCredited,
      alreadyCredited: result.alreadyCredited,
    });
  } catch (error) {
    console.error('Error processing Razorpay webhook:', error);
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    );
  }
}
