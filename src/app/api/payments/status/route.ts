import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb, paymentOrders } from '@/db';
import { auth } from '@/lib/auth/server';
import { fulfillPaidOrder, markOrderFailedIfUnpaid } from '@/lib/payments';
import {
  fetchRazorpayOrderPayments,
  getRazorpayCredentials,
} from '@/lib/razorpay';

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Please sign in to check payment status.' },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';

    if (!orderId) {
      return NextResponse.json(
        { error: 'Missing required orderId.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const [order] = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.razorpayOrderId, orderId))
      .limit(1);

    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (order.userId !== session.user.id) {
      return NextResponse.json(
        { error: 'Order does not belong to the signed-in account.' },
        { status: 403 }
      );
    }

    if (order.status === 'paid' && order.creditedAt) {
      return NextResponse.json({
        status: 'paid',
        orderId: order.razorpayOrderId,
        paymentId: order.razorpayPaymentId,
        packId: order.packId,
      });
    }

    const credentials = getRazorpayCredentials();
    if (!credentials) {
      return NextResponse.json({
        status: order.status === 'failed' ? 'failed' : 'pending',
        orderId: order.razorpayOrderId,
      });
    }

    try {
      const items = await fetchRazorpayOrderPayments(order.razorpayOrderId, credentials);

      const captured = items.find(
        (p) => p.status === 'captured' && p.order_id === order.razorpayOrderId
      );
      if (captured) {
        const result = await fulfillPaidOrder({
          orderId: order.razorpayOrderId,
          paymentId: captured.id,
          source: 'poll',
          expectedUserId: session.user.id,
          expectedAmountPaise: captured.amount,
          expectedCurrency: captured.currency,
        });

        if (result.ok) {
          return NextResponse.json({
            status: 'paid',
            orderId: result.orderId,
            paymentId: result.paymentId,
            packId: result.packId,
            credits: result.credits,
          });
        }
      }

      const authorized = items.find(
        (p) => p.status === 'authorized' && p.order_id === order.razorpayOrderId
      );
      if (authorized) {
        return NextResponse.json({
          status: 'authorized',
          orderId: order.razorpayOrderId,
          paymentId: authorized.id,
        });
      }

      if (items.length > 0 && items.every((p) => p.status === 'failed')) {
        await markOrderFailedIfUnpaid(order.razorpayOrderId);
        return NextResponse.json({
          status: 'failed',
          orderId: order.razorpayOrderId,
        });
      }

      return NextResponse.json({
        status: 'pending',
        orderId: order.razorpayOrderId,
      });
    } catch (apiError) {
      console.error('Error fetching Razorpay order payments:', apiError);
      return NextResponse.json({
        status: 'pending',
        orderId: order.razorpayOrderId,
      });
    }
  } catch (error) {
    console.error('Error checking Razorpay payment status:', error);
    return NextResponse.json(
      { error: 'Unable to check payment status.' },
      { status: 500 }
    );
  }
}
