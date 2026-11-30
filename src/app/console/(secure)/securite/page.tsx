import { notFound } from "next/navigation";
import Link from "next/link";
import { requireConsoleUser } from "@/lib/console/guard";
import { loadSecurity } from "@/lib/console/securityData";
import { revokeSessionsAction } from "@/app/actions/console-security";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

const LEVEL: Record<string, string> = { "élevé": "bg-red-50 text-red-700", "moyen": "bg-orange-50 text-orange-700", "faible": "bg-green-50 text-green-700" };

export default async function SecuritePage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const s = await loadSecurity();

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-xl font-bold">Sécurité</h1>
      <p className="text-sm text-muted">Indicateurs agrégés par entreprise. Aucun détail individuel.</p>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Fraude à l&apos;échelle de la plateforme (30 jours)</h2>
        <p className="mb-3 text-xs text-muted">Appareil partagé par plusieurs employés, positions identiques au mètre près, pointages en série (moins de 10 s).</p>
        {s.fraud.length === 0 ? <p className="text-sm text-muted">Aucun pointage sur la période.</p> : (
          <ul className="divide-y divide-border text-sm">
            {s.fraud.map((f) => (
              <li key={f.orgId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href={`/console/entreprises/${f.orgId}`} className="hover:underline">{f.name}</Link>
                <span className="text-xs text-muted">appareils partagés {f.sharedDevices} · positions {f.samePositionGroups} · séries {f.bursts}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL[f.level]}`}>{f.level}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Connexions à la console</h2>
        <ul className="divide-y divide-border text-sm">
          {s.logins.map((l, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
              <span>{l.who} · {l.ip ?? "IP inconnue"}</span>
              <span className="text-xs text-muted">{l.at.toLocaleString("fr-FR", { timeZone: "UTC" })} · {l.browser}</span>
            </li>
          ))}
          {s.logins.length === 0 && <li className="py-2 text-muted">Aucune connexion enregistrée.</li>}
        </ul>
        <p className="mt-2 text-xs text-muted">Un appareil inconnu déclenche un e-mail au membre concerné.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Conformité</h2>
        <ul className="space-y-2 text-sm">
          <li>Chiffrement configuré : {s.encryptionConfigured ? "oui" : "NON, à corriger"}</li>
          <li>Entreprises avec des CGU non acceptées dans la version en vigueur : {s.termsMissing.length === 0 ? "aucune" : s.termsMissing.join(", ")}</li>
          <li>Pointages au-delà de la durée de conservation : {s.retentionOverdue.length === 0 ? "aucun" : s.retentionOverdue.map((r) => `${r.name} (${r.count}, conservation ${r.months} mois)`).join(" · ")}</li>
        </ul>
      </section>

      <section className="space-y-4 rounded-2xl border border-red-200 bg-surface p-4">
        <h2 className="font-semibold">Révocation d&apos;urgence</h2>
        <p className="text-sm">Met fin à toutes les sessions d&apos;une entreprise : ses utilisateurs doivent se reconnecter. Confirmation par phrase exacte.</p>
        <ConsoleForm action={revokeSessionsAction} submitLabel="Révoquer les sessions de l'entreprise" hidden={{ scope: "org" }}>
          <Field label="Identifiant de l'entreprise (copié depuis sa fiche)"><input name="orgId" required className={inputClass} /></Field>
          <Field label="Phrase : REVOQUER nom de l'entreprise"><input name="confirmation" required className={inputClass} /></Field>
        </ConsoleForm>
        <ConsoleForm action={revokeSessionsAction} submitLabel="Révoquer toutes les sessions de la plateforme" hidden={{ scope: "all" }} danger>
          <Field label="Phrase : REVOQUER TOUT"><input name="confirmation" required className={inputClass} /></Field>
        </ConsoleForm>
      </section>
    </div>
  );
}
