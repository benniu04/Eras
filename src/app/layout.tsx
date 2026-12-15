import type { Metadata, Viewport } from "next";
import { Anybody } from "next/font/google";
import "./globals.css";

// One family for everything. Its width axis (50–150) is what gives era titles their shape.
const anybody = Anybody({
  variable: "--font-anybody",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "Eras",
  description: "Your Spotify listening, told in chapters.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1e0f3a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anybody.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
