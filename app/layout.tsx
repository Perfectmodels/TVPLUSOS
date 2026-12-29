import type { Metadata } from "next";
import "@fontsource-variable/commissioner";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/spline-sans-mono";
import "./globals.css";
import "./editorial.css";
import "./welcome-eye.css";
import "./welcome-intro.css";
import "./aos-design.css";
import { AppShell } from "@/components/app-shell";
import { ActionConfirmation } from "@/components/action-confirmation";
import { ToastViewport } from "@/components/toast-viewport";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl || "https://tvplusaos.com"),
  title: "TV+ AOS | Système éditorial de TV+ Afrique",
  description:
    "TV+ AOS, le système opérationnel éditorial, audiovisuel et numérique de TV+ Afrique.",
  applicationName: "TV+ AOS",
  icons: {
    icon: "/tvplus-aos-icon.png",
    apple: "/tvplus-aos-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "TV+ AOS",
    title: "TV+ AOS | Espace de travail",
    description:
      "Le système opérationnel éditorial, audiovisuel et numérique de TV+ Afrique.",
    images: [
      {
        url: "/TVplus-AOS-partage.png",
        width: 1200,
        height: 630,
        alt: "Logo TV+ AOS",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TV+ AOS | Espace de travail",
    description:
      "Le système opérationnel éditorial, audiovisuel et numérique de TV+ Afrique.",
    images: ["/TVplus-AOS-partage.png"],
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
        <ActionConfirmation />
      </body>
    </html>
  );
}
