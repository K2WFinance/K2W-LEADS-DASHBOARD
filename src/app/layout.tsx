import type { Metadata } from "next";
import { figtree } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "K2WFINANCE — Leads Dashboard",
  description: "Internal lead viewer and campaign attribution analytics for K2WFINANCE.",
  icons: {
    icon: "/assets/k2wfinance-logo.png",
  },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={figtree.variable}>
      <body>{children}</body>
    </html>
  );
}
