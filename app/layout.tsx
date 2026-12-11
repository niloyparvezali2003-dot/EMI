import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = {
  title: "Private EMI Manager",
  description: "A private workspace for personal loan and EMI records.",
  applicationName: "Private EMI Manager",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/brand/emi-favicon-64.png", sizes: "64x64", type: "image/png" },
      { url: "/brand/emi-logo-symbol.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/brand/emi-app-icon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#183F35",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AppShell>{children}</AppShell></body></html>;
}
