import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { THEME_BOOT } from "@/lib/theme-boot";

// Gabarito (display) + Rethink Sans (text), self-hosted — same pairing as Quanta.
const display = localFont({
  src: "./fonts/gabarito-latin-wght-normal.woff2",
  weight: "400 900",
  variable: "--font-display-face",
  display: "swap",
  fallback: ["Arial Black", "Arial", "sans-serif"],
});
const text = localFont({
  src: [
    { path: "./fonts/rethink-sans-latin-wght-normal.woff2", style: "normal" },
    { path: "./fonts/rethink-sans-latin-wght-italic.woff2", style: "italic" },
  ],
  weight: "400 800",
  variable: "--font-text",
  display: "swap",
  fallback: ["Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: { default: "Kvest — Free JEE & NEET preparation", template: "%s · Kvest" },
  description:
    "Kvest is a free, student-first JEE and NEET preparation platform: curated question bank, realistic mock tests, private analytics and a mistake book.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#05081a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${GeistMono.variable}`} data-theme="kvest" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-dvh font-sans">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
