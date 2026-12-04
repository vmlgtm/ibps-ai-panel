import { renderOgCard } from '@/lib/og-card';

export const alt = 'IBPS PO 80:20 & SBI PO 75:25 Final Merit Calculator — Merit';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function CalculatorOpenGraphImage() {
  return renderOgCard({
    eyebrow: 'FINAL MERIT CALCULATOR',
    title: 'IBPS 80:20 & SBI 75:25',
    subtitle:
      'IBPS PO: Mains /225 at 80 plus interview /100 at 20. SBI PO: Mains /230 at 75 plus Phase III /50 at 25.',
  });
}
