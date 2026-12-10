"use client";
// "Reportar un error": enlace discreto en el pie de /scores que abre un formulario pequeño. Envía la página
// actual (ruta + título) junto con el mensaje, así se llega directo al resultado que falla.
import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export interface ReportLabels {
  link: string;
  title: string;
  hint: string;
  message: string;
  email: string;
  send: string;
  sending: string;
  cancel: string;
  sent: string;
  error: string;
}

export default function ReportError({ labels }: { labels: ReportLabels }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [err, setErr] = useState("");

  const close = () => {
    setOpen(false);
    if (status === "sent") {
      setStatus("idle");
      setMsg("");
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setErr("");
    try {
      const qs = search?.toString();
      const res = await fetch("/api/scores/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg, email, website, path: pathname + (qs ? `?${qs}` : ""), title: document.title }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setErr(j?.error || labels.error);
        setStatus("error");
        return;
      }
      setStatus("sent");
    } catch {
      setErr(labels.error);
      setStatus("error");
    }
  }

  return (
    <div className="border-t border-white/10 pt-4 text-center">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-xs text-ice-100/50 hover:text-ice-50 hover:underline">
          {labels.link}
        </button>
      ) : (
        <div className="mx-auto max-w-md rounded-xl border border-white/10 bg-white/5 p-4 text-left">
          {status === "sent" ? (
            <div className="space-y-3">
              <p className="text-sm text-ice-50">{labels.sent}</p>
              <button type="button" onClick={close} className="text-xs text-accent hover:underline">
                {labels.cancel}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <div className="text-sm font-semibold text-white">{labels.title}</div>
              <p className="text-xs text-ice-100/60">{labels.hint}</p>
              {/* Honeypot: invisible para personas */}
              <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
              <textarea
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                required
                minLength={5}
                maxLength={2000}
                rows={4}
                placeholder={labels.message}
                className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={200}
                placeholder={labels.email}
                className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-accent"
              />
              {status === "error" && <p className="text-xs text-rose-400">{err}</p>}
              <div className="flex items-center gap-3">
                <button
                  disabled={status === "sending"}
                  className="rounded-lg border border-indigo-500 bg-indigo-600/20 px-4 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30 disabled:opacity-50"
                >
                  {status === "sending" ? labels.sending : labels.send}
                </button>
                <button type="button" onClick={close} className="text-xs text-ice-100/60 hover:underline">
                  {labels.cancel}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
