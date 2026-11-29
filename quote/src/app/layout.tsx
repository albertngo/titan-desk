import type { Metadata, Viewport } from "next";
import { PT_Serif } from "next/font/google";
import "./globals.css";
import "./phone.css";
import { isCustomerDeployment } from "@/lib/mode";

/** Titan's brand type (2024 brand guide, 2026-11-07): PT Serif for the top bar's wordmark and the customer
 *  page's headings. Staff screens otherwise use each machine's own font (Segoe UI on the store's Windows PCs);
 *  Inter and Cysan load on the customer page only (CustomerQuote.tsx). */
const ptSerif = PT_Serif({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-ptserif", display: "swap" });

const base: Metadata = {
  title: { default: "Titan Quotes", template: "%s · Titan Quotes" },
  description: "Titan Flooring quoting",
  robots: { index: false, follow: false },
};

/** The staff app installs to a phone's home screen and opens full-screen (Albert, 2026-11-29; vault
 *  `05_decisions/2026-11-29-quote-app-installable-phone-shell`). The customer deployment stays a plain web page.
 *  The manifest is a static file, `public/manifest.webmanifest`, so only this links it (an `app/manifest.ts` is linked
 *  on every page, customer links included). It loads before sign-in (the proxy's OPEN_ON_STAFF) and is 404 on the
 *  customer deployment. No service worker: installing doesn't need one, and quotes are never kept offline. */
export function generateMetadata(): Metadata {
  if (isCustomerDeployment()) return base;
  return {
    ...base,
    applicationName: "Titan Quotes",
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, statusBarStyle: "default", title: "Quotes" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
    formatDetection: { telephone: false },
  };
}

/** viewportFit "cover" lets the installed app run under the notch and home bar; phone.css pads for them. */
export function generateViewport(): Viewport {
  const v: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff", colorScheme: "light" };
  return isCustomerDeployment() ? v : { ...v, viewportFit: "cover" };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={ptSerif.variable}>
      <body>{children}</body>
    </html>
  );
}
