import type { MetadataRoute } from 'next';
import { CONTENT_LAST_UPDATED, SITE_URL } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, lastModified: CONTENT_LAST_UPDATED, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/calculator`, lastModified: CONTENT_LAST_UPDATED, changeFrequency: 'monthly', priority: 0.85 },
    {
      url: `${SITE_URL}/guides`,
      lastModified: new Date('2026-12-05T00:00:00.000Z'),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/guides/ibps-sbi-po-interview-questions-answers`,
      lastModified: new Date('2026-12-05T00:00:00.000Z'),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/guides/ibps-sbi-po-interview-format-weightage-documents`,
      lastModified: new Date('2026-12-05T00:00:00.000Z'),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    { url: `${SITE_URL}/pricing`, lastModified: CONTENT_LAST_UPDATED, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/contact`, lastModified: CONTENT_LAST_UPDATED, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/privacy`, lastModified: CONTENT_LAST_UPDATED, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: CONTENT_LAST_UPDATED, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/refunds`, lastModified: CONTENT_LAST_UPDATED, changeFrequency: 'monthly', priority: 0.3 },
  ];
}
