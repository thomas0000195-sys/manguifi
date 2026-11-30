import { notFound } from "next/navigation";
import { requireConsoleUser } from "@/lib/console/guard";
import { loadProductAnalytics } from "@/lib/console/productData";

const USAGE_LABELS: Record<string, string> = {
  site_created: "Création d'un site",
  employee_created: "Ajout d'un employé",
  csv_import: "Import CSV",
  punch_recorded: "Pointage",
};
const PLATFORM_LABELS: Record<string, string> = { android: "Android", ios: "iPhone", web: "Web", inconnu: "Inconnu" };

export default async function ProduitPage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const p = await loadProductAnalytics();
  const days = (n: number | null) => (n === null ? "—" : `${n} j`);

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-xl font-bold">Analyse produit</h1>
      <p className="text-sm text-muted">Sur 30 jours. Aucune donnée personnelle : ni nom, ni téléphone, ni identifiant d&apos;employé.</p>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Utilisation des fonctionnalités</h2>
        <ul className="space-y-2 text-sm">
          {p.usage.map((u) => (
            <li key={u.name} className="flex justify-between">
              <span>{USAGE_LABELS[u.name] ?? u.name}</span>
              <span className="text-muted">{u.companies} entreprise(s){u.percent !== null ? ` · ${u.percent} %` : ""}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Planning, export de paie, multi-site, rapports et partage du code d&apos;accès ne sont pas encore mesurés.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Temps d&apos;activation (médiane)</h2>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div><dt className="text-xs text-muted">Premier site</dt><dd className="font-semibold">{days(p.activation.premierSite)}</dd></div>
          <div><dt className="text-xs text-muted">Premier employé</dt><dd className="font-semibold">{days(p.activation.premierEmploye)}</dd></div>
          <div><dt className="text-xs text-muted">Premier pointage</dt><dd className="font-semibold">{days(p.activation.premierPointage)}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-muted">Calculé à partir des dates de création existantes. Le délai vers le premier rapport n&apos;est pas encore mesuré.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Imports CSV</h2>
        <p className="text-sm">{p.csv.imports} import(s) · {p.csv.filesWithRejects} avec des lignes rejetées · {p.csv.rejectedRows} ligne(s) rejetée(s)</p>
        <p className="mt-2 text-xs text-muted">Les causes (encodage, colonnes, format du téléphone) ne sont pas encore distinguées.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Appareils</h2>
        <ul className="space-y-2 text-sm">
          {p.platforms.map((x) => (
            <li key={x.platform} className="flex justify-between"><span>{PLATFORM_LABELS[x.platform] ?? x.platform}</span><span className="text-muted">{x.count} événement(s)</span></li>
          ))}
          {p.platforms.length === 0 && <li className="text-muted">Pas encore d&apos;événement sur 30 jours.</li>}
        </ul>
        <p className="mt-2 text-xs text-muted">La précision GPS et le taux de refus d&apos;autorisation ne sont pas encore enregistrés : ils demandent une modification du pointage.</p>
      </section>
    </div>
  );
}
