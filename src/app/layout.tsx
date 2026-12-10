import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import Providers from "./providers";
import NavBar from "./nav-bar";
import Footer from "./_components/Footer";
import PwaRegister from "./_components/PwaRegister";
import InstallBanner from "./_components/InstallBanner";
import { getLocale } from "@/lib/i18n/getLocale";
import { LocaleProvider } from "@/lib/i18n/LocaleContext";

// Antes las fuentes se cargaban con <link> a fonts.googleapis.com: eso
// obliga al navegador a hacer 3 peticiones en cadena (preconnect → CSS →
// archivo de fuente) a un dominio externo antes de poder pintar el texto
// con la tipografía final — en móvil (CPU/red limitadas) eso penaliza
// bastante el score de Speed Insights, sobre todo en la primera visita sin
// caché. next/font/google descarga las fuentes en el build y las sirve
// autoalojadas desde el propio dominio, sin esa ronda extra ni parpadeo.
const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "600", "900"],
  variable: "--font-display",
  display: "swap",
});
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const BASE_URL = process.env.NEXTAUTH_URL || "https://rollartfantasy.com";
const SITE_TITLE = "Rollart Fantasy — Artistic Skating Fantasy & Predictions";
// Texto fijo en inglés: es lo que ven los rastreadores (WhatsApp, X, Facebook, Google) al compartir un enlace,
// y no dependen de la cookie de idioma. Sin referencias a eventos concretos: la web es permanente.
const SITE_DESCRIPTION =
  "Artistic skating results, records and skater comparisons, plus a fantasy game: pick your skaters and compete in the global ranking.";

// metadataBase + openGraph/twitter: sin esto, cuando alguien comparte un
// enlace de la web en WhatsApp/Twitter/Facebook no aparece ninguna tarjeta
// (ni imagen, ni título, ni descripción) — solo la URL pelada. La imagen
// referenciada (opengraph-image.png, junto a este archivo) la detecta Next
// automáticamente por convención de nombre.
export const viewport: Viewport = {
  themeColor: "#020617",
};

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  applicationName: "Rollart Fantasy",
  appleWebApp: { capable: true, title: "Rollart Fantasy", statusBarStyle: "black-translucent" },
  title: { default: SITE_TITLE, template: `%s — Rollart Fantasy` },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: BASE_URL,
    siteName: "Rollart Fantasy",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Idioma elegido por el visitante (cookie "locale", por defecto español) —
  // se lee aquí para que tanto el <html lang> como todos los componentes
  // cliente de más abajo (NavBar, formularios...) arranquen ya en el idioma
  // correcto, sin parpadeo. Ver src/lib/i18n/.
  const locale = getLocale();

  return (
    <html lang={locale} className={`${fraunces.variable} ${inter.variable}`}>
      <body className="font-body flex min-h-screen flex-col">
        <LocaleProvider initialLocale={locale}>
          <Providers>
            <NavBar />
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-8">{children}</main>
            <Footer />
            <PwaRegister />
            <InstallBanner />
          </Providers>
        </LocaleProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
