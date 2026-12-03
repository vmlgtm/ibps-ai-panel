import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/server';
import { getDb, paymentOrders } from '@/db';
import {
  createRazorpayOrder,
  getPaidPack,
  getRazorpayCredentials,
} from '@/lib/razorpay';

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Please sign in to purchase a pack.' },
        { status: 401 }
      );
    }

    const credentials = getRazorpayCredentials();
    if (!credentials) {
      return NextResponse.json(
        {
          error:
            'Online checkout is temporarily unavailable. Please try again shortly or contact support.',
        },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const pack = getPaidPack(body.packId);
    if (!pack) {
      return NextResponse.json(
        { error: 'Invalid practice pack selected.' },
        { status: 400 }
      );
    }

    const receipt = `merit_${pack.id === 'board-pass' ? 'bp' : 'st'}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const rzpOrder = await createRazorpayOrder(
      {
        amountPaise: pack.amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          userId: session.user.id,
          packId: pack.id,
          email: session.user.email || '',
        },
      },
      credentials
    );

    const db = getDb();
    await db.insert(paymentOrders).values({
      razorpayOrderId: rzpOrder.id,
      userId: session.user.id,
      packId: pack.id,
      amountPaise: pack.amountPaise,
      currency: 'INR',
      status: 'created',
    });

    return NextResponse.json({
      orderId: rzpOrder.id,
      amount: pack.amountPaise,
      currency: 'INR',
      keyId: credentials.keyId,
      pack: {
        id: pack.id,
        name: pack.name,
        description: pack.description,
      },
      prefill: {
        name: session.user.name || '',
        email: session.user.email || '',
      },
    });
  } catch (error) {
    console.error('Error creating Razorpay order:', error);
    return NextResponse.json(
      { error: 'Unable to initiate Razorpay checkout. Please try again.' },
      { status: 500 }
    );
  }
}
