import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata = createPageMetadata({
  title: 'Interview Room',
  description: 'Live 4-member mock interview room on Merit.',
  path: '/room',
  noIndex: true,
});

export default function RoomLayout({ children }: { children: ReactNode }) {
  return children;
}
