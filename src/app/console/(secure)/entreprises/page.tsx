import Link from "next/link";
import { listCompanies } from "@/lib/console/companyDetail";
import { computeAccess } from "@/lib/subscription";

const DAY = 24 * 60 * 60 * 1000;

function fmtDate(d: Date | null) {
  return d ? d.toLocaleDateString("fr-FR") : "—";
}

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; archives?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = sp.status ?? "";
  const archived = sp.archives === "1";
  const orgs = await listCompanies({ q, status, archived });
  const now = new Date();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Entreprises</h1>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/console/entreprises/nouvelle" className="rounded-xl bg-navy-900 px-4 py-2 font-semibold text-white">Nouvelle entreprise</Link>
          <a href="/api/console/export?type=entreprises" className="rounded-xl border border-border px-3 py-2 font-medium">Excel : entreprises</a>
          <a href="/api/console/export?type=abonnements" className="rounded-xl border border-border px-3 py-2 font-medium">Excel : abonnements</a>
          <a href="/api/console/export?type=paiements" className="rounded-xl border border-border px-3 py-2 font-medium">Excel : paiements</a>
        </div>
      </div>

      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Rechercher par nom" className="rounded-xl border border-border px-3 py-2 text-sm" />
        <select name="status" defaultValue={status} className="rounded-xl border border-border px-3 py-2 text-sm">
          <option value="">Tous les statuts</option>
          <option value="active">Actives</option>
          <option value="suspended">Suspendues</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="archives" value="1" defaultChecked={archived} /> Archivées uniquement
        </label>
        <button className="rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white">Filtrer</button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-navy-50 text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2">Nom</th>
              <th className="px-3 py-2">Formule</th>
              <th className="px-3 py-2">Abonnement</th>
              <th className="px-3 py-2">Fin d&apos;essai / échéance</th>
              <th className="px-3 py-2">Employés</th>
              <th className="px-3 py-2">Sites</th>
              <th className="px-3 py-2">Statut</th>
              <th className="px-3 py-2">Inscrite le</th>
            </tr>
          </thead>
          <tbody>
            {orgs.map((o) => {
              const sub = o.subscription;
              const access = computeAccess(sub, now);
              const maxE = access.maxEmployees;
              const maxS = access.maxSites;
              const nearLimit =
                (maxE !== null && o._count.employees >= maxE * 0.9) || (maxS !== null && o._count.sites >= maxS * 0.9);
              const end = sub?.status === "ESSAI" ? sub.trialEndDate : sub?.currentPeriodEnd ?? null;
              const daysLeft = end ? Math.ceil((end.getTime() - now.getTime()) / DAY) : null;
              return (
                <tr key={o.id} className="border-t border-border">
                  <td className="px-3 py-2">
                    <Link href={`/console/entreprises/${o.id}`} className="font-medium hover:underline">{o.name}</Link>
                    {nearLimit && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">Proche de la limite</span>}
                  </td>
                  <td className="px-3 py-2">{sub ? sub.plan : "—"}</td>
                  <td className="px-3 py-2">{sub ? sub.status : "Non configuré"}{access.limited ? " · accès limité" : ""}</td>
                  <td className="px-3 py-2">
                    {fmtDate(end)}
                    {daysLeft !== null && daysLeft >= 0 && daysLeft <= 7 && <span className="ml-1 text-xs text-amber-700">({daysLeft} j)</span>}
                  </td>
                  <td className="px-3 py-2">{o._count.employees}{maxE !== null ? ` / ${maxE}` : ""}</td>
                  <td className="px-3 py-2">{o._count.sites}{maxS !== null ? ` / ${maxS}` : ""}</td>
                  <td className="px-3 py-2">
                    {o.deletedAt ? "Archivée" : o.suspendedAt ? "Suspendue" : "Active"}
                  </td>
                  <td className="px-3 py-2">{o.createdAt.toLocaleDateString("fr-FR")}</td>
                </tr>
              );
            })}
            {orgs.length === 0 && (
              <tr><td className="px-3 py-4 text-muted" colSpan={8}>Aucune entreprise.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        <Link href="/console/entreprises?archives=1" className="underline">Voir les entreprises archivées</Link>
      </p>
    </div>
  );
}
