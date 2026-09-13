import type { Metadata, Viewport } from "next";
import { Poppins, JetBrains_Mono } from "next/font/google";
import { BottomNav } from "@/components/ui/BottomNav";
import { SyncEngine } from "@/components/system/SyncEngine";
import { RegisterServiceWorker } from "@/components/system/RegisterServiceWorker";
import { AuthSessionProvider } from "@/components/system/AuthSessionProvider";
import { ToastProvider } from "@/components/system/ToastProvider";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { buildThemeCss } from "@/lib/theme";
import "./globals.css";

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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#ef4d80",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const session = await auth();
  let themeCss: string | null = null;
  if (session?.user) {
    const prefs = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { secondaryColor: true, theme: true },
    });
    if (prefs) themeCss = buildThemeCss(prefs.secondaryColor, prefs.theme);
  }

  return (
    <html
      lang="fr"
      className={`${poppins.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>{themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}</head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <AuthSessionProvider>
          <ToastProvider>
            <SyncEngine />
            <RegisterServiceWorker />
            <main className="flex-1 pb-20">{children}</main>
            <BottomNav />
          </ToastProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
