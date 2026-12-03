import { auth } from '@/lib/auth/server';

export default auth.middleware({
  loginUrl: '/auth/sign-in',
  publicRoutes: [
    '/',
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
    '/api/token',
    '/api/dossier',
    '/api/evaluate',
    '/api/payments/create-order',
    '/api/payments/verify',
    '/api/payments/status',
    '/api/webhooks/razorpay',
  ],
});

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
