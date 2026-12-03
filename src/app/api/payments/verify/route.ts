import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb, paymentOrders } from '@/db';
import { auth } from '@/lib/auth/server';
import { fulfillPaidOrder, markOrderFailedIfUnpaid } from '@/lib/payments';
import {
  fetchRazorpayPayment,
  getRazorpayCredentials,
  verifyCheckoutSignature,
} from '@/lib/razorpay';

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Please sign in to verify payment.' },
        { status: 401 }
      );
    }

    const credentials = getRazorpayCredentials();
    if (!credentials) {
      return NextResponse.json(
        { error: 'Payment verification is temporarily unavailable.' },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const serverOrderId =
      typeof body.order_id === 'string' ? body.order_id.trim() : '';
    const checkoutOrderId =
      typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const paymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const signature =
      typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

    const lookupOrderId = serverOrderId || checkoutOrderId;
    if (!lookupOrderId || !paymentId || !signature) {
      return NextResponse.json(
        { error: 'Missing required Razorpay verification fields.' },
        { status: 400 }
      );
    }

    if (serverOrderId && checkoutOrderId && serverOrderId !== checkoutOrderId) {
      return NextResponse.json(
        { error: 'Order ID mismatch.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const [dbOrder] = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.razorpayOrderId, lookupOrderId))
      .limit(1);

    if (!dbOrder) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (dbOrder.userId !== session.user.id) {
      return NextResponse.json(
        { error: 'Order does not belong to the signed-in account.' },
        { status: 403 }
      );
    }

    // Verify signature using the server-stored order_id per Razorpay Standard Checkout docs.
    const validSignature = verifyCheckoutSignature({
      orderId: dbOrder.razorpayOrderId,
      paymentId,
      signature,
      keySecret: credentials.keySecret,
    });

    if (!validSignature) {
      return NextResponse.json(
        { error: 'Invalid payment signature.' },
        { status: 400 }
      );
    }

    // Confirm live payment status is captured before granting credits.
    const payment = await fetchRazorpayPayment(paymentId, credentials);

    if (payment.order_id !== dbOrder.razorpayOrderId) {
      return NextResponse.json(
        { error: 'Payment does not match this order.' },
        { status: 400 }
      );
    }

    if (
      payment.amount !== dbOrder.amountPaise ||
      payment.currency.toUpperCase() !== dbOrder.currency.toUpperCase()
    ) {
      return NextResponse.json(
        { error: 'Payment amount or currency mismatch.' },
        { status: 400 }
      );
    }

    if (payment.status === 'authorized') {
      return NextResponse.json(
        {
          success: false,
          pending: true,
          status: 'authorized',
          orderId: dbOrder.razorpayOrderId,
          paymentId: payment.id,
          message:
            'Payment is authorized and awaiting capture by Razorpay. Your credits will unlock automatically once captured.',
        },
        { status: 202 }
      );
    }

    if (payment.status !== 'captured') {
      if (payment.status === 'failed') {
        await markOrderFailedIfUnpaid(dbOrder.razorpayOrderId);
      }
      return NextResponse.json(
        {
          error:
            'Payment was not captured. Please try again or contact support if debited.',
        },
        { status: 400 }
      );
    }

    const result = await fulfillPaidOrder({
      orderId: dbOrder.razorpayOrderId,
      paymentId: payment.id,
      source: 'verify',
      expectedUserId: session.user.id,
      expectedAmountPaise: payment.amount,
      expectedCurrency: payment.currency,
    });

    if (!result.ok) {
      if (result.reason === 'ORDER_NOT_FOUND') {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      }
      if (result.reason === 'FORBIDDEN') {
        return NextResponse.json(
          { error: 'Order does not belong to the signed-in account.' },
          { status: 403 }
        );
      }
      return NextResponse.json(
        { error: 'Unable to fulfill payment order.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      alreadyCredited: result.alreadyCredited,
      orderId: result.orderId,
      paymentId: result.paymentId,
      packId: result.packId,
      credits: result.credits,
    });
  } catch (error) {
    console.error('Error verifying Razorpay payment:', error);
    return NextResponse.json(
      { error: 'Failed to verify payment. Credits will sync automatically via webhook.' },
      { status: 500 }
    );
  }
}
