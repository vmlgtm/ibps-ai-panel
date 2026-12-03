import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/server';
import { fulfillPaidOrder } from '@/lib/payments';
import { getRazorpayCredentials, verifyCheckoutSignature } from '@/lib/razorpay';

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
    const orderId =
      typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const paymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const signature =
      typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json(
        { error: 'Missing required Razorpay verification fields.' },
        { status: 400 }
      );
    }

    const validSignature = verifyCheckoutSignature({
      orderId,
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

    const result = await fulfillPaidOrder({
      orderId,
      paymentId,
      source: 'verify',
      expectedUserId: session.user.id,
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
