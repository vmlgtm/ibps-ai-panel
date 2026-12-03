import { NextResponse, connection } from 'next/server';
import { pingDatabase } from '@/db';

export async function GET() {
  await connection();
  try {
    const dbOk = await pingDatabase();
    const authConfigured = Boolean(
      process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_COOKIE_SECRET
    );
    if (!dbOk) {
      return NextResponse.json(
        { ok: false, database: 'disconnected', authConfigured },
        { status: 503 }
      );
    }
    return NextResponse.json({
      ok: true,
      database: 'connected',
      authConfigured,
    });
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json(
      { ok: false, database: 'error', authConfigured: false },
      { status: 500 }
    );
  }
}
