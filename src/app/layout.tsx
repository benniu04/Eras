import type { Metadata, Viewport } from "next";
import { Mona_Sans } from "next/font/google";
import "./globals.css";

// One family for everything. Its width axis (75–125) is what gives era titles their shape.
const mona = Mona_Sans({
  variable: "--font-mona",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "Eras",
  description: "Your Spotify listening, told in chapters.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${mona.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
