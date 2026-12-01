import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

// Parte de Scores solo para usuarios registrados (los resultados y protocolos básicos son públicos).
export async function isLoggedIn(): Promise<boolean> {
  try {
    const s = await getServerSession(authOptions);
    return Boolean(s?.user);
  } catch {
    return false;
  }
}

const btn = "rounded-lg px-4 py-2 text-sm font-bold transition";

function Actions({ path }: { path: string }) {
  const cb = encodeURIComponent(path);
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Link href={`/login?callbackUrl=${cb}`} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-500`}>
        Iniciar sesión
      </Link>
      <Link href={`/register?callbackUrl=${cb}`} className={`${btn} border border-white/20 text-ice-50 hover:border-white/40`}>
        Crear cuenta gratis
      </Link>
    </div>
  );
}

export function LoginWall({ what, path }: { what: string; path: string }) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-white/10 bg-white/[0.04] p-6 text-center">
      <h1 className="font-display text-2xl font-extrabold text-white">Solo para usuarios registrados</h1>
      <p className="mt-2 text-sm text-ice-100/70">Inicia sesión o crea una cuenta gratis para ver {what}.</p>
      <div className="flex justify-center">
        <Actions path={path} />
      </div>
    </div>
  );
}

export function ChartWall({ path }: { path: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center text-sm text-ice-100/70">
      La gráfica de evolución es solo para usuarios registrados.
      <div className="flex justify-center">
        <Actions path={path} />
      </div>
    </div>
  );
}
