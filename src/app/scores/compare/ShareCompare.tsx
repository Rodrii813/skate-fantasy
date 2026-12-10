"use client";
// Compartir una comparación: copiar el enlace (lleva los dos patinadores y los filtros), compartir con el menú
// del móvil y la imagen para historias de Instagram (9:16).
import { useEffect, useState } from "react";
import CompareImage from "./CompareImage";
import type { ImgPayload } from "@/lib/compareImage";

export default function ShareCompare({
  path,
  payload,
  title,
  labels,
}: {
  path: string;
  payload: ImgPayload | null;
  title: string;
  labels: { share: string; copy: string; copied: string; story: string; working: string };
}) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  const url = () => window.location.origin + path;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(labels.copy, url());
    }
  }
  const btn = "rounded-lg border border-white/15 px-3 py-1.5 text-xs text-accent hover:border-white/40";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} className={btn}>
        {copied ? labels.copied : labels.copy}
      </button>
      {canShare && (
        <button type="button" onClick={() => navigator.share({ title, url: url() }).catch(() => {})} className={btn}>
          {labels.share}
        </button>
      )}
      {payload && <CompareImage payload={payload} labels={{ story: labels.story, working: labels.working }} />}
    </div>
  );
}
