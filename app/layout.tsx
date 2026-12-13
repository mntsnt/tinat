import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { ThemeProvider } from "./components/ThemeProvider";
import { ConfirmProvider } from "./components/ui/ConfirmDialog";
import { ClientShell } from "./components/layout/ClientShell";
import { OfflineServiceWorker } from "./components/OfflineServiceWorker";
import { SITE_URL } from "@/lib/siteUrl";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Tinat — Collect & Analyze Health Research Data",
    template: "%s | Tinat",
  },
  description:
    "Tinat helps researchers collect reliable study data online or in the field and analyze it directly with Table 1, χ², t-tests, ANOVA, correlation, and logistic regression.",
  applicationName: "Tinat",
  keywords: [
    "Tinat",
    "health research",
    "public health research",
    "Ethiopia research platform",
    "survey data collection",
    "field data collection",
    "epidemiology",
    "research participants",
  ],
  authors: [{ name: "Tinat" }],
  creator: "Tinat",
  publisher: "Tinat",
  category: "Health Research",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Tinat",
    title: "Tinat — Collect & Analyze Health Research Data",
    description:
      "Collect reliable study data online or in the field and analyze Table 1, hypothesis tests, and Odds Ratios directly on Tinat.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tinat — Collect & Analyze Health Research Data",
    description:
      "Collect reliable study data online or in the field and analyze Table 1, hypothesis tests, and Odds Ratios directly on Tinat.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/tinat-mark.png", type: "image/png", sizes: "512x512" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16", media: "(prefers-color-scheme: light)" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32", media: "(prefers-color-scheme: light)" },
      { url: "/tinat-mark.png", type: "image/png", sizes: "512x512", media: "(prefers-color-scheme: light)" },
      { url: "/favicon-dark-32x32.png", type: "image/png", sizes: "32x32", media: "(prefers-color-scheme: dark)" },
      { url: "/favicon-dark.png", type: "image/png", sizes: "512x512", media: "(prefers-color-scheme: dark)" },
    ],
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased scroll-smooth"
      data-scroll-behavior="smooth"
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,300..800;1,300..800&family=Noto+Sans+Ethiopic:wght@400;500;600;700&family=Outfit:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning className="min-h-full flex flex-col bg-background text-foreground ">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  "@id": `${SITE_URL}/#website`,
                  url: SITE_URL,
                  name: "Tinat",
                  alternateName: ["Tinat Health Research", "Tinat Platform"],
                  description:
                    "Tinat helps researchers collect reliable study data online or in the field and analyze results directly with built-in biostatistics.",
                  inLanguage: "en",
                  publisher: { "@id": `${SITE_URL}/#organization` },
                },
                {
                  "@type": "Organization",
                  "@id": `${SITE_URL}/#organization`,
                  name: "Tinat",
                  url: SITE_URL,
                  logo: {
                    "@type": "ImageObject",
                    url: `${SITE_URL}/tinat-mark.png`,
                    width: 512,
                    height: 512,
                  },
                  description:
                    "A health research platform for publishing studies, recruiting participants, collecting field data, and managing research projects in Ethiopia.",
                  sameAs: [
                    "https://x.com/tinat_et",
                    "https://t.me/tinat_et",
                    "https://www.linkedin.com/company/tinatet",
                  ],
                },
              ],
            }).replace(/</g, "\\u003c"),
          }}
        />
        <OfflineServiceWorker />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {/*
            ClientShell detects whether we are inside a dashboard route.
            If yes → renders children only (dashboards have their own shell).
            If no  → wraps children with the public Navbar and Footer.
          */}
          <ConfirmProvider>
            <ClientShell navbar={<Navbar />} footer={<Footer />}>
              {children}
            </ClientShell>
          </ConfirmProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
