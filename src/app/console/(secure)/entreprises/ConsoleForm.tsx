"use client";

import { useActionState, type ReactNode } from "react";

type FormState = { error?: string; success?: boolean; id?: string; message?: string };
type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Formulaire de la console : une action serveur, erreur et confirmation affichées sous le bouton. */
export default function ConsoleForm({
  action,
  submitLabel,
  hidden = {},
  danger = false,
  children,
}: {
  action: FormAction;
  submitLabel: string;
  hidden?: Record<string, string>;
  danger?: boolean;
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p className="text-sm text-green-700">{state.message ?? "Enregistré."}</p>}
      <button
        disabled={pending}
        className={`rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${danger ? "bg-red-600" : "bg-navy-900"}`}
      >
        {pending ? "Enregistrement…" : submitLabel}
      </button>
    </form>
  );
}

