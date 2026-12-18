import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { BoostBanner } from "@/components/Boost";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Heat Engine",
  description: "AI-driven whole-house heating control",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Heat Engine" },
  icons: { apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a0a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} min-h-screen bg-background text-foreground`}>
        <Nav />
        <BoostBanner />
        <main className="container mx-auto px-4 py-6 max-w-6xl">{children}</main>
      </body>
    </html>
  );
}
