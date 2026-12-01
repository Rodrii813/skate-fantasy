"use client";

import { useState } from "react";

// Botón compacto de "compartir la web" para el pie de página: share sheet nativo si existe; si no,
// copia el enlace al portapapeles y lo confirma.
export default function ShareFooterButton({
  label,
  copiedLabel,
  shareTitle,
  shareText,
}: {
  label: string;
  copiedLabel: string;
  shareTitle: string;
  shareText: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.origin : "";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url });
      } catch {
        // cancelado por el usuario
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // sin permisos de portapapeles
    }
  };

  return (
    <button type="button" onClick={handleShare} className="hover:text-ice-100/80">
      {copied ? copiedLabel : label}
    </button>
  );
}
