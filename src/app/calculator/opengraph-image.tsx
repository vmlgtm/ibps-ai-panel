import { renderOgCard } from '@/lib/og-card';

export const alt = 'IBPS & SBI PO 80:20 Final Merit Calculator — Merit';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function CalculatorOpenGraphImage() {
  return renderOgCard({
    eyebrow: '80:20 MERIT CALCULATOR',
    title: 'IBPS & SBI PO Final Merit Calculator',
    subtitle:
      'Convert your Mains score and 100-mark interview target into your projected final merit out of 100.',
  });
}
