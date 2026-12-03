import { renderOgCard } from '@/lib/og-card';

export const alt = 'Merit — 4-Member AI Practice Interview Board for IBPS & SBI PO';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return renderOgCard({
    eyebrow: 'IBPS PO & SBI PO',
    title: '4-Member AI Practice Interview Board',
    subtitle:
      'Live voice interviews with DAF cross-questioning, RBI policy drills, and a 100-mark scorecard.',
  });
}
