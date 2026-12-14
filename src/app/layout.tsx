import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/figtree";
import "@fontsource-variable/manrope";
import "@fontsource-variable/nunito";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { getThemeConfig } from "@/lib/appearance";
import { currentServerTheme, themeBootScript, themeById } from "@/lib/themes";
import { ThemeSync } from "@/components/theme-sync";

export const metadata: Metadata = {
  title: { default: "Familie", template: "%s · Familie" },
  description: "Alles van ons gezin op één plek",
  appleWebApp: { capable: true, title: "Familie", statusBarStyle: "default" },
};

async function currentThemeConfig() {
  const user = await getCurrentUser().catch(() => null);
  return getThemeConfig(user?.id ?? null);
}

export async function generateViewport(): Promise<Viewport> {
  const config = await currentThemeConfig();
  return {
    themeColor: themeById(currentServerTheme(config)).themeColor,
    width: "device-width",
    initialScale: 1,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const config = await currentThemeConfig();
  return (
    // Het thema wordt vóór de eerste weergave in de browser bijgesteld (zon of toestel), vandaar suppressHydrationWarning.
    <html lang="nl-BE" data-theme={currentServerTheme(config)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript(config) }} />
      </head>
      <body className="min-h-dvh antialiased">
        <ThemeSync config={config} />
        {children}
      </body>
    </html>
  );
}
