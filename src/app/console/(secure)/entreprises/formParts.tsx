import type { ReactNode } from "react";

/** Champ de formulaire avec libellé. Composant serveur : utilisable dans les pages. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

export const inputClass = "w-full rounded-xl border border-border px-3 py-2 text-sm";
