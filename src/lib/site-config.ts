export interface PricingPack {
  id: 'free' | 'starter' | 'board-pass';
  name: string;
  priceInr: number;
  priceLabel: string;
  sessionSummary: string;
  perSessionNote: string;
  validityLabel: string;
  popular?: boolean;
  ctaLabel: string;
  ctaHref: string;
  features: string[];
}

const CANONICAL_SITE_URL = 'https://www.meritboard.in';

/**
 * Production serves https://www.meritboard.in. The apex host 308-redirects there
 * from the Vercel domain settings (there is no redirect in this repo). Canonical
 * URLs, Open Graph, JSON-LD, and the sitemap follow that host. An env value that
 * still points at the apex is rewritten so tags cannot disagree with the redirect.
 */
function resolveSiteUrl(raw: string | undefined): string {
  const input = raw?.trim() || CANONICAL_SITE_URL;
  try {
    const url = new URL(input);
    if (url.hostname === 'meritboard.in') {
      url.hostname = 'www.meritboard.in';
    }
    url.hash = '';
    url.search = '';
    const path = url.pathname.replace(/\/+$/, '');
    return path ? `${url.origin}${path}` : url.origin;
  } catch {
    return CANONICAL_SITE_URL;
  }
}

export const SITE_CONFIG = {
  brandName: 'Merit',
  tagline: 'Independent AI Practice Interview Board for IBPS & SBI PO',
  siteUrl: resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL),
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@meritboard.in',
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '',
  supportHours: 'Mon–Sat, 10:00 AM – 7:00 PM IST',
  businessLocation: process.env.NEXT_PUBLIC_BUSINESS_LOCATION || 'India',
  operatorName: process.env.NEXT_PUBLIC_OPERATOR_NAME || 'Merit',
  lastUpdated: 'December 2, 2026',
  nonAffiliationNotice:
    'Merit is an independent AI-powered interview practice platform and is not affiliated with, endorsed by, or connected to IBPS, SBI, RBI, or any government authority.',
  aiAccuracyNotice:
    'All panelist responses, RBI/banking figures, current affairs, and scorecards are AI-generated for practice only and may contain mistakes or outdated rates. Always verify facts against official RBI, IBPS, and bank circulars.',
} as const;

export const PRICING_PACKS: PricingPack[] = [
  {
    id: 'free',
    name: 'Free mock interview with 1 panelist',
    priceInr: 0,
    priceLabel: '₹0',
    sessionSummary: '1 Session',
    perSessionNote: 'Chairman seat, up to 2 questions',
    validityLabel: 'No sign-in or payment required',
    ctaLabel: 'Start free mock interview',
    ctaHref: '/room?seat=1',
    features: [
      '1 mock interview with the Chairman (Seat 1, up to 2 questions)',
      'Real-time voice conversation in Indian English, Hinglish, or Hindi',
      'Personalized DAF & hometown cross-questioning',
      'Sample evaluation scorecard & model answer feedback',
    ],
  },
  {
    id: 'starter',
    name: 'Starter Pack',
    priceInr: 199,
    priceLabel: '₹199',
    sessionSummary: '3 Full Mocks',
    perSessionNote: '₹66 per full 4-member board',
    validityLabel: '60-day validity · One-time payment',
    ctaLabel: 'Get Starter Pack',
    ctaHref: '/pricing',
    features: [
      '3 Full 4-Member Board Interviews (Chairman, RBI, Economist, HR)',
      'Pre-interview dossier with RBI & current affairs brief',
      '100-mark scorecard with Mains 80:20 weightage estimate',
      'Anti-bluff detection & optional webcam posture feedback',
      'No subscription or auto-renewal',
    ],
  },
  {
    id: 'board-pass',
    name: 'Complete Board Pass',
    priceInr: 499,
    priceLabel: '₹499',
    sessionSummary: '10 Practice Sessions',
    perSessionNote: '5 Full Mocks + 5 Single-Seat Drills',
    validityLabel: '60-day validity · One-time payment',
    popular: true,
    ctaLabel: 'Get Complete Board Pass',
    ctaHref: '/pricing',
    features: [
      '5 Full 4-Member Board Interviews + 5 Single-Seat Drills',
      'Standard & Stress Panel board temperaments',
      'Adaptive weakness tracking & fresh-angle question rotation',
      'Full verbatim transcripts, critiques & ideal model answers',
      'Single-candidate profile lock · No auto-renewal',
    ],
  },
];
