import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata = createPageMetadata({
  title: 'Evaluation Scorecard',
  description: '100-mark mock interview scorecard and debrief on Merit.',
  path: '/report',
  noIndex: true,
});

export default function ReportLayout({ children }: { children: ReactNode }) {
  return children;
}
