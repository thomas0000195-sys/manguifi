import Link from "next/link";
import { loadClientHealth, INACTIVITY_DAYS } from "@/lib/console/indicatorsData";
import { loadLatestClientHealth, loadRiskAlerts } from "@/lib/console/clientHealthJob";
import { RISK_LABELS, type RiskAlert } from "@/lib/console/clientHealth";
import { prisma } from "@/lib/prisma";
import { createFounderTaskAction, setFounderTaskDoneAction } from "@/app/actions/console-tasks";
import ConsoleForm from "../entreprises/ConsoleForm";
import { inputClass } from "../entreprises/formParts";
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
  const [health, scores, risks, tasks] = await Promise.all([
    loadClientHealth(),
    loadLatestClientHealth(),
    loadRiskAlerts(),
    prisma.founderTask.findMany({ where: { done: false }, orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }], take: 50, select: { id: true, title: true, companyId: true, dueDate: true } }),
  ]);
  const riskMessage = (name: string, alert: RiskAlert) =>
    alert === "pas_de_connexion_admin"
      ? `Bonjour, c'est Manguifi. Nous n'avons pas vu d'administrateur connecté chez ${name} depuis un moment. Besoin d'aide ?`
      : alert === "paiement_en_retard"
        ? `Bonjour, c'est Manguifi. Votre abonnement pour ${name} est en retard de règlement. Pouvons-nous en parler ?`
        : alert === "ticket_non_resolu"
          ? `Bonjour, c'est Manguifi. Nous revenons vers ${name} au sujet de votre demande de support en attente.`
          : `Bonjour, c'est Manguifi. Les pointages de ${name} ont baissé ces deux dernières semaines. Qu'est-ce qui pourrait vous aider ?`;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Santé des clients</h1>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Risques de départ</h2>
        <p className="mb-3 text-xs text-muted">Une action par alerte : message WhatsApp ou e-mail prérempli, note et tâche de suivi.</p>
        {risks.length === 0 ? <p className="text-sm text-muted">Aucun risque détecté.</p> : (
          <ul className="space-y-4 text-sm">
            {risks.map((r) => (
              <li key={r.orgId} className="space-y-2 rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/console/entreprises/${r.orgId}`} className="font-medium hover:underline">{r.name}</Link>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {r.alerts.map((a) => <span key={a} className="rounded-full bg-red-50 px-2 py-0.5 text-red-700">{RISK_LABELS[a]}</span>)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {(() => {
                    const wa = whatsappRelanceLink(r.phone, riskMessage(r.name, r.alerts[0]));
                    return wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-border px-2 py-1 font-medium">WhatsApp</a> : <span className="text-muted">Pas de téléphone</span>;
                  })()}
                  <Link href={`/console/entreprises/${r.orgId}?onglet=notes`} className="rounded-lg border border-border px-2 py-1 font-medium">Ajouter une note</Link>
                </div>
                <ConsoleForm action={createFounderTaskAction} submitLabel="Créer la tâche de suivi" hidden={{ companyId: r.orgId }}>
                  <input name="title" required minLength={3} defaultValue={`Suivi : ${r.name}`} className={inputClass} />
                </ConsoleForm>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Tâches de suivi ouvertes</h2>
        {tasks.length === 0 ? <p className="text-sm text-muted">Aucune tâche ouverte.</p> : (
          <ul className="divide-y divide-border text-sm">
            {tasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{t.title}{t.dueDate ? ` · échéance ${t.dueDate.toLocaleDateString("fr-FR")}` : ""}</span>
                <ConsoleForm action={setFounderTaskDoneAction} submitLabel="Marquer faite" hidden={{ id: t.id, done: "true" }} />
              </li>
            ))}
          </ul>
        )}
      </section>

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
