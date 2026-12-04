import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { AccountProvider } from "@/components/AccountProvider";
import { AuthAnalytics } from "@/components/AuthAnalytics";
import { GoogleTags } from "@/components/GoogleTags";
import { JsonLd } from "@/components/JsonLd";
import { SITE_URL } from "@/lib/seo";
import { PRICING_PACKS, SITE_CONFIG } from "@/lib/site-config";
import "./globals.css";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const sans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.siteUrl),
  title: {
    default: "Merit — AI Practice Interview Board for IBPS & SBI PO",
    template: "%s — Merit",
  },
  description:
    "Independent AI-powered 4-member mock interview practice platform for IBPS PO & SBI PO candidates. Built for practice only; verify all figures against official RBI and IBPS circulars.",
  category: "education",
  alternates: {
    canonical: "/",
  },
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: SITE_CONFIG.brandName,
    statusBarStyle: "default",
  },
  openGraph: {
    title: "Merit — AI Practice Interview Board for IBPS & SBI PO",
    description: SITE_CONFIG.tagline,
    url: "/",
    siteName: SITE_CONFIG.brandName,
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Merit — AI Practice Interview Board for IBPS & SBI PO",
    description: SITE_CONFIG.tagline,
  },
};

const rootJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_CONFIG.brandName,
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
      email: SITE_CONFIG.supportEmail,
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_CONFIG.brandName,
      url: SITE_URL,
      description: SITE_CONFIG.tagline,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      inLanguage: ["en-IN", "hi-IN"],
      provider: { "@id": `${SITE_URL}/#organization` },
      offers: PRICING_PACKS.map((pack) => ({
        "@type": "Offer",
        name: pack.name,
        price: pack.priceInr,
        priceCurrency: "INR",
        url: `${SITE_URL}${pack.ctaHref}`,
      })),
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-[#18181B] font-sans selection:bg-[#4F46E5] selection:text-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-[#18181B] focus:text-white focus:text-xs focus:font-semibold"
        >
          Skip to main content
        </a>
        <JsonLd data={rootJsonLd} />
        <GoogleTags />
        <AuthAnalytics />
        <AccountProvider>{children}</AccountProvider>
        <Analytics />
      </body>
    </html>
  );
}
