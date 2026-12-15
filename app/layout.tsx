import type { Metadata } from "next";
import "./globals.css";
import "./welcome-eye.css";
import "./welcome-intro.css";
import { AppShell } from "@/components/app-shell";
import { ToastViewport } from "@/components/toast-viewport";
import { Analytics } from "@vercel/analytics/next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: "TV+A OS | Système éditorial de TV+ Afrique",
  description:
    "TV+A OS, le système opérationnel éditorial, audiovisuel et numérique de TV+ Afrique.",
  applicationName: "TV+A OS",
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "TV+A OS",
    title: "TV+A OS | TV+ Afrique",
    description:
      "Le système opérationnel éditorial, audiovisuel et numérique de TV+ Afrique.",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "TV+ Afrique — TV+A OS",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TV+A OS | TV+ Afrique",
    description:
      "Le système opérationnel éditorial, audiovisuel et numérique de TV+ Afrique.",
    images: ["/opengraph-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&amp;display=swap" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@600;700&amp;family=Rajdhani:wght@400;500;600;700&amp;family=Share+Tech+Mono&amp;display=swap" />
      </head>
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
        <ToastViewport />
        <Analytics />
      </body>
    </html>
  );
}
