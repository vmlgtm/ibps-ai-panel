import { renderOgCard } from '@/lib/og-card';

export const alt = 'Merit Pricing — One-Time IBPS & SBI PO Practice Packs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function PricingOpenGraphImage() {
  return renderOgCard({
    eyebrow: 'PRICING · ₹199 & ₹499',
    title: 'One-Time Practice Packs for Interview Season',
    subtitle:
      'Start with a free mock interview with 1 panelist. 60-day validity via UPI or card, with no auto-renewal.',
  });
}
