"use client";
// Lista que enseña los primeros N elementos y un botón para ir viendo más (los elementos llegan ya pintados desde el servidor).
import { useState, type ReactNode } from "react";

export default function ShowMoreList({ items, pageSize = 8, moreLabel, className }: { items: ReactNode[]; pageSize?: number; moreLabel: string; className?: string }) {
  const [n, setN] = useState(pageSize);
  const rest = items.length - n;
  return (
    <div className={className}>
      {items.slice(0, n)}
      {rest > 0 && (
        <button
          type="button"
          onClick={() => setN(n + pageSize)}
          className="w-full px-4 py-2.5 text-center text-xs font-semibold text-accent hover:bg-white/5"
        >
          {moreLabel} ({rest})
        </button>
      )}
    </div>
  );
}
