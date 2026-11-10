import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TV+A OS",
  description: "Le système opérationnel éditorial et audiovisuel de TV+ Afrique.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
