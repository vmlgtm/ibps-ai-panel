import type { Metadata } from 'next';
import { SITE_CONFIG } from './site-config';

export const SITE_URL = SITE_CONFIG.siteUrl.replace(/\/$/, '');

export const CONTENT_LAST_UPDATED = new Date('2026-12-03T00:00:00.000Z');

export const DEFAULT_OG_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: 'Merit — 4-Member AI Practice Interview Board for IBPS & SBI PO',
};

export const DEFAULT_TWITTER_IMAGE = {
  url: '/twitter-image',
  width: 1200,
  height: 630,
  alt: 'Merit — 4-Member AI Practice Interview Board for IBPS & SBI PO',
};

interface CreatePageMetadataOptions {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noIndex?: boolean;
  absoluteTitle?: boolean;
  useDefaultSocialImages?: boolean;
}

export function createPageMetadata({
  title,
  description,
  path,
  keywords,
  noIndex = false,
  absoluteTitle = false,
  useDefaultSocialImages = false,
}: CreatePageMetadataOptions): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} — ${SITE_CONFIG.brandName}`;

  if (noIndex) {
    return {
      title: absoluteTitle ? { absolute: title } : title,
      description,
      alternates: { canonical: path },
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  return {
    title: absoluteTitle ? { absolute: title } : title,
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
      ...(useDefaultSocialImages ? { images: [DEFAULT_OG_IMAGE] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      ...(useDefaultSocialImages ? { images: [DEFAULT_TWITTER_IMAGE] } : {}),
    },
  };
}
