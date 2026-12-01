import Link from "next/link";
import type { Metadata } from "next";

// Mientras se prueba, la sección no se indexa (quitar `robots` al lanzarla).
export const metadata: Metadata = {
  title: { default: "Rollart Scores", template: "%s · Rollart Scores" },
  robots: { index: false, follow: false },
};

export default function ScoresLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen text-ice-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-white/10 pb-4">
          <Link href="/scores" className="font-display text-2xl font-extrabold tracking-tight text-white">
            Rollart <span className="text-gold">Scores</span>
          </Link>
          <Link href="/scores/j" className="text-sm text-accent hover:underline">
            Jueces
          </Link>
          <Link href="/scores/top" className="text-sm text-accent hover:underline">
            Rankings
          </Link>
          <Link href="/scores/records" className="text-sm text-accent hover:underline">
            Récords
          </Link>
          <form action="/scores" className="flex-1 min-w-[220px] max-w-md">
            <input
              type="text"
              name="q"
              placeholder="Buscar patinador…"
              className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </form>
        </div>
        {children}
      </div>
    </div>
  );
}
