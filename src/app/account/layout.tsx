import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata = createPageMetadata({
  title: 'Account & Credits',
  description: 'Manage your Merit candidate profile, practice credits, and payment history.',
  path: '/account',
  noIndex: true,
});

export default function AccountLayout({ children }: { children: ReactNode }) {
  return children;
}
