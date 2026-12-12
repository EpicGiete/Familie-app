import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Familie", template: "%s · Familie" },
  description: "Alles van ons gezin op één plek",
  appleWebApp: { capable: true, title: "Familie", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#4f46e5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl-BE">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
