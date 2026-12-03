import { auth } from '@/lib/auth/server';

export default auth.middleware({
  loginUrl: '/auth/sign-in',
  publicRoutes: [
    '/',
    '/pricing',
    '/contact',
    '/privacy',
    '/terms',
    '/refunds',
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
    '/api/webhooks/razorpay',
  ],
});

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
