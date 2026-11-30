import Link from "next/link";
import { loadClientHealth, INACTIVITY_DAYS } from "@/lib/console/indicatorsData";
import { loadLatestClientHealth } from "@/lib/console/clientHealthJob";
import { whatsappRelanceLink } from "@/lib/console/indicators";

function relanceMessage(name: string, reason: "inactive" | "unpaid") {
  return reason === "unpaid"
    ? `Bonjour, c'est Manguifi. Votre abonnement pour ${name} est en attente de règlement. Pouvons-nous en parler ?`
    : `Bonjour, c'est Manguifi. Nous n'avons pas vu de pointage chez ${name} depuis quelques jours. Besoin d'aide pour démarrer ?`;
}

function RelanceLinks({ name, phone, email, reason }: { name: string; phone: string | null; email: string | null; reason: "inactive" | "unpaid" }) {
  const wa = whatsappRelanceLink(phone, relanceMessage(name, reason));
  const subject = encodeURIComponent(`Manguifi : ${reason === "unpaid" ? "abonnement en attente" : "votre équipe"}`);
  const body = encodeURIComponent(relanceMessage(name, reason));
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      {wa ? (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-border px-2 py-1 font-medium">WhatsApp</a>
      ) : (
        <span className="text-muted">Pas de téléphone</span>
      )}
      {email && (
        <a href={`mailto:${email}?subject=${subject}&body=${body}`} className="rounded-lg border border-border px-2 py-1 font-medium">E-mail</a>
      )}
    </div>
  );
}

export default async function ClientsPage() {
  const [health, scores] = await Promise.all([loadClientHealth(), loadLatestClientHealth()]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Santé des clients</h1>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Score de santé (le plus fragile en tête)</h2>
        <p className="mb-3 text-xs text-muted">Vert : 70 et plus · orange : 40 à 69 · rouge : moins de 40. Calcul quotidien.</p>
        {scores.length === 0 ? (
          <p className="text-sm text-muted">Pas encore de score : il est calculé chaque jour à 07 h.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {scores.map((r) => (
              <li key={r.orgId} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/console/entreprises/${r.orgId}`} className="font-medium hover:underline">{r.name}</Link>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "vert" ? "bg-green-50 text-green-700" : r.status === "orange" ? "bg-orange-50 text-orange-700" : "bg-red-50 text-red-700"}`}>{r.score} · {r.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Abonnements impayés</h2>
        {health.unpaid.length === 0 ? (
          <p className="text-sm text-muted">Aucun impayé.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {health.unpaid.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{o.name}</span>
                <RelanceLinks name={o.name} phone={o.contactPhone} email={o.contactEmail} reason="unpaid" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Sans pointage depuis plus de {INACTIVITY_DAYS} jours</h2>
        {health.inactive.length === 0 ? (
          <p className="text-sm text-muted">Toutes les entreprises pointent.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {health.inactive.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{o.name}</p>
                  <p className="text-xs text-muted">
                    Dernier pointage : {o.lastPunch ? o.lastPunch.toLocaleDateString("fr-FR") : "aucun"}
                  </p>
                </div>
                <RelanceLinks name={o.name} phone={o.contactPhone} email={o.contactEmail} reason="inactive" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
