import type { Metadata } from 'next';
import { SITE_CONFIG } from './site-config';

export const SITE_URL = SITE_CONFIG.siteUrl.replace(/\/$/, '');

export const CONTENT_LAST_UPDATED = new Date('2026-12-03T00:00:00.000Z');

interface CreatePageMetadataOptions {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noIndex?: boolean;
}

export function createPageMetadata({
  title,
  description,
  path,
  keywords,
  noIndex = false,
}: CreatePageMetadataOptions): Metadata {
  const fullTitle = `${title} — ${SITE_CONFIG.brandName}`;

  if (noIndex) {
    return {
      title,
      description,
      alternates: { canonical: path },
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  return {
    title,
    description,
    ...(keywords ? { keywords } : {}),
    alternates: {
      canonical: path,
    },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: SITE_CONFIG.brandName,
      locale: 'en_IN',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
    },
  };
}
