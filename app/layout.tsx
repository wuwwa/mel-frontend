import type { Metadata, Viewport } from "next";
import "./globals.css";
import { fontVars } from "./fonts";
import { site } from "@/lib/content";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";

// Tint mobile browser chrome (address bar / status bar) to the night background
// (--color-night, oklch(0.163 0.003 30) → #0f0d0d) so it blends into the dark
// site instead of a default grey.
export const viewport: Viewport = {
  themeColor: "#0f0d0d",
};

// Mel's own OG card (ships in public/og). Resolved against metadataBase below.
const OG = "/og/og-default.png";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: site.name,
  description: site.description,
  alternates: { canonical: site.url },
  openGraph: {
    title: site.name,
    description: site.description,
    url: site.url,
    siteName: site.name,
    type: "website",
    images: [OG],
  },
  twitter: {
    card: "summary_large_image",
    title: site.name,
    description: site.description,
    images: [OG],
  },
};

// Minimal, accurate structured data so search engines understand what Mel is
// (a voice product) and who makes it — enables richer results / knowledge hints.
// Values come from `site` so they can't drift from the rest of the head.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${site.url}/#website`,
      url: site.url,
      name: site.name,
      description: site.description,
      publisher: { "@id": `${site.url}/#org` },
    },
    {
      "@type": "Organization",
      "@id": `${site.url}/#org`,
      name: "iFini Corporation",
      url: site.url,
      logo: `${site.url}/og/og-default.png`,
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={fontVars}>
      <body className="antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <Nav />
        {children}
        <Footer />
      </body>
    </html>
  );
}
