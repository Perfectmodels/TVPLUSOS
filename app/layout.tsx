import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/app-shell";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: "TV+ OS | Gestion des équipes",
  description:
    "TV+ OS centralise les équipes, les pointages et les opérations du groupe TV+ Afrique.",
  applicationName: "TV+ OS",
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "TV+ OS",
    title: "TV+ OS | Gestion des équipes",
    description:
      "Le portail de pilotage des équipes et des opérations de TV+ Afrique.",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "TV+ Afrique — TV+ OS, gestion des équipes",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TV+ OS | Gestion des équipes",
    description:
      "Le portail de pilotage des équipes et des opérations de TV+ Afrique.",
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
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
