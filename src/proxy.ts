import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/server';

const PROTECTED_PREFIXES = ['/account'] as const;
const OAUTH_VERIFIER_PARAM = 'neon_auth_session_verifier';

const authProxy = auth.middleware({
  loginUrl: '/auth/sign-in',
  publicRoutes: [
    '/',
    '/room',
    '/report',
    '/pricing',
    '/pricing/opengraph-image',
    '/calculator',
    '/calculator/opengraph-image',
    '/contact',
    '/privacy',
    '/terms',
    '/refunds',
    '/opengraph-image',
    '/twitter-image',
    '/llms.txt',
    '/manifest.webmanifest',
    '/robots.txt',
    '/sitemap.xml',
    '/icons',
    '/api/health',
    '/api/account',
    '/api/anon/attach',
    '/api/token',
    '/api/sessions/end',
    '/api/dossier',
    '/api/evaluate',
    '/api/payments/create-order',
    '/api/payments/verify',
    '/api/payments/status',
    '/api/webhooks/razorpay',
  ],
});

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export default function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  // Unknown public URLs fall through so the app 404 renders. Auth still runs
  // for signed-in areas and for the OAuth return, which can land on any callback.
  if (isProtectedPath(pathname) || searchParams.has(OAUTH_VERIFIER_PARAM)) {
    return authProxy(request);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
