import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { ThemeProvider } from "./components/ThemeProvider";
import { ConfirmProvider } from "./components/ui/ConfirmDialog";
import { ClientShell } from "./components/layout/ClientShell";
import { OfflineServiceWorker } from "./components/OfflineServiceWorker";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://tinat.app.aletcloud.com"),
  title: {
    default: "Health Research & Data Collection in Ethiopia | Tinat",
    template: "%s | Tinat",
  },
  description:
    "Tinat helps researchers publish health studies, collect reliable survey data, manage field enumerators, and export coded datasets across Ethiopia.",
  applicationName: "Tinat",
  keywords: [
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
    title: "Health Research & Data Collection in Ethiopia | Tinat",
    description:
      "Publish health studies, collect reliable survey data, and manage field data collection across Ethiopia.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Health Research & Data Collection in Ethiopia | Tinat",
    description:
      "Publish health studies, collect reliable survey data, and manage field data collection across Ethiopia.",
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
      { url: "/favicon.ico?v=3", sizes: "any" },
      { url: "/favicon-32x32.png?v=3", type: "image/png", sizes: "32x32" },
      { url: "/tinat-mark.png?v=3", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/apple-icon.png?v=3", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=3",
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
              "@type": "Organization",
              "@id": "https://tinat.app.aletcloud.com/#organization",
              name: "Tinat",
              url: "https://tinat.app.aletcloud.com",
              logo: "https://tinat.app.aletcloud.com/tinat-mark.png",
              description:
                "A health research platform for publishing studies, recruiting participants, collecting field data, and managing research projects in Ethiopia.",
              sameAs: [
                "https://x.com/tinat_app",
                "https://linkedin.com/company/tinatapp",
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
