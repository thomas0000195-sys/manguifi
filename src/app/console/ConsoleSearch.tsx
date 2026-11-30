"use client";

import { useEffect, useState, useTransition } from "react";
import { searchConsoleAction, type SearchResult } from "@/app/actions/console-search";

/** Recherche universelle : Ctrl+K sur ordinateur, bouton loupe sur téléphone. */
export default function ConsoleSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [pending, start] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = (value: string) => {
    setQ(value);
    start(async () => {
      setResults(await searchConsoleAction(value));
    });
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium">
        Rechercher (Ctrl+K)
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-20" role="dialog" aria-label="Recherche">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-surface p-4 shadow-xl">
            <input
              autoFocus
              value={q}
              onChange={(e) => run(e.target.value)}
              placeholder="Entreprise, matricule MGF-…, téléphone, facture, prospect, ticket"
              className="w-full rounded-xl border border-border px-3 py-2 text-sm"
            />
            <ul className="mt-3 max-h-80 divide-y divide-border overflow-y-auto text-sm">
              {pending && <li className="py-2 text-muted">Recherche…</li>}
              {!pending && q.length >= 2 && results.length === 0 && <li className="py-2 text-muted">Aucun résultat.</li>}
              {results.map((r, i) => (
                <li key={i}>
                  <a href={r.href} className="flex justify-between gap-3 py-2 hover:underline">
                    <span>{r.label}</span>
                    <span className="text-xs text-muted">{r.kind}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
