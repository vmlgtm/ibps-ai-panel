import type { Metadata } from "next";
import { Bricolage_Grotesque, DM_Sans, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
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

export const metadata: Metadata = {
  title: {
    default: "Merit — AI Practice Interview Board for IBPS & SBI PO",
    template: "%s — Merit",
  },
  description:
    "Independent AI-powered 4-member mock interview practice platform for IBPS PO & SBI PO candidates. Built for practice only; verify all figures against official RBI and IBPS circulars.",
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
        {children}
        <Analytics />
      </body>
    </html>
  );
}
