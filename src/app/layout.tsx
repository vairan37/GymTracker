import type { Metadata, Viewport } from "next";
import { cache } from "react";
import { Poppins, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { BottomNav } from "@/components/ui/BottomNav";
import { SideNav } from "@/components/ui/SideNav";
import { MainShell } from "@/components/ui/MainShell";
import { SyncEngine } from "@/components/system/SyncEngine";
import { RegisterServiceWorker } from "@/components/system/RegisterServiceWorker";
import { AuthSessionProvider } from "@/components/system/AuthSessionProvider";
import { ToastProvider } from "@/components/system/ToastProvider";
import { WhatsNewDialog } from "@/components/changelog/WhatsNewDialog";
import { RestIsland } from "@/components/session/RestIsland";
import { ResumeSession } from "@/components/system/ResumeSession";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { buildThemeCss, LIGHT_NEUTRALS, DARK_NEUTRALS } from "@/lib/theme";
import "./globals.css";

// Shared between generateViewport and RootLayout so both read the same
// preferences without issuing the query twice per request.
const getThemePrefs = cache(async () => {
  const session = await auth();
  if (!session?.user) return null;
  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: { secondaryColor: true, theme: true },
  });
});

const poppins = Poppins({
  variable: "--font-body",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-heading",
  weight: ["500", "700", "800"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GymTracker",
  description: "Suivi de séances de musculation, hors-ligne d'abord.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GymTracker",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    // Next only emits the newer `mobile-web-app-capable` tag; this legacy
    // one is what actually triggers standalone mode on iOS < 17.4.
    "apple-mobile-web-app-capable": "yes",
  },
};

export async function generateViewport(): Promise<Viewport> {
  const prefs = await getThemePrefs();
  const theme = prefs?.theme ?? "system";
  const themeColor: Viewport["themeColor"] =
    theme === "dark"
      ? DARK_NEUTRALS.bg
      : theme === "light"
        ? LIGHT_NEUTRALS.bg
        : [
            { media: "(prefers-color-scheme: light)", color: LIGHT_NEUTRALS.bg },
            { media: "(prefers-color-scheme: dark)", color: DARK_NEUTRALS.bg },
          ];

  return {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    viewportFit: "cover",
    themeColor,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const prefs = await getThemePrefs();
  const themeCss = prefs ? buildThemeCss(prefs.secondaryColor, prefs.theme) : null;

  return (
    <html
      lang="fr"
      className={`${poppins.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>{themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}</head>
      <body className="min-h-dvh flex flex-col bg-background text-foreground">
        <AuthSessionProvider>
          <ToastProvider>
            <SyncEngine />
            <RegisterServiceWorker />
            {prefs && <WhatsNewDialog />}
            {prefs && <RestIsland />}
            {prefs && <ResumeSession />}
            {/* Opaque strip behind the iOS status bar: with black-translucent the page
                draws under it, so scrolled content would otherwise show through. */}
            <div
              aria-hidden
              className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-background"
            />
            <MainShell>{children}</MainShell>
            <SideNav />
            <BottomNav />
          </ToastProvider>
        </AuthSessionProvider>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
