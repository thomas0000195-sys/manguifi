import Link from "next/link";
import { notFound } from "next/navigation";
import { getCompanyDetail } from "@/lib/console/companyDetail";
import { PLAN_CODES, PLANS, priceFor } from "@/lib/console/pricing";
import { formatInvoiceNumber } from "@/lib/console/billing";
import {
  updateCompanyLegalAction,
  archiveCompanyAction,
  restoreCompanyAction,
  purgeCompanyAction,
  setSubscriptionAction,
  extendTrialAction,
  recordPaymentAction,
  addCompanyNoteAction,
  grantDerogationAction,
  revokeDerogationAction,
  setFeatureAction,
} from "@/app/actions/console-company";
import { suspendCompanyAction, reactivateCompanyAction } from "@/app/actions/console-actions";
import { startViewAsAction } from "@/app/actions/console-viewas";
import { applyPromoAction } from "@/app/actions/console-promo";
import { loadClientHealthHistory } from "@/lib/console/clientHealthJob";
import { loadCompanyTimeline } from "@/lib/console/companyDetail";
import ConsoleForm from "../ConsoleForm";
import { Field, inputClass } from "../formParts";

const TABS = [
  { key: "infos", label: "Infos" },
  { key: "utilisateurs", label: "Utilisateurs" },
  { key: "sites", label: "Sites" },
  { key: "abonnement", label: "Abonnement" },
  { key: "activite", label: "Activité" },
  { key: "notes", label: "Notes internes" },
] as const;

const PAYMENT_LABELS: Record<string, string> = {
  WAVE: "Wave",
  ORANGE_MONEY: "Orange Money",
  VIREMENT: "Virement",
  ESPECES: "Espèces",
  PAYDUNYA: "PayDunya",
};

function fmt(d: Date | null | undefined) {
  return d ? d.toLocaleDateString("fr-FR") : "—";
}

export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ onglet?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const c = await getCompanyDetail(id);
  const healthHistory = c ? await loadClientHealthHistory(id) : [];
  const timeline = c ? await loadCompanyTimeline(id) : [];
  if (!c) notFound();

  const tab = TABS.some((t) => t.key === sp.onglet) ? sp.onglet! : "infos";
  const sub = c.subscription;
  const hidden = { orgId: c.id };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/console/entreprises" className="text-sm text-muted underline">← Entreprises</Link>
        <h1 className="mt-2 text-xl font-bold">{c.name}</h1>
        <p className="text-sm text-muted">
          {c.archived ? "Archivée" : c.suspended ? "Suspendue" : "Active"} · inscrite le {fmt(c.createdAt)}
          {sub ? ` · formule ${sub.plan} (${sub.status})` : " · abonnement non configuré"}
        </p>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/console/entreprises/${c.id}?onglet=${t.key}`}
            className={`rounded-t-lg px-3 py-2 text-sm ${tab === t.key ? "bg-navy-900 font-semibold text-white" : "text-navy-800 hover:bg-navy-50"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "infos" && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-1 font-semibold">Voir en tant que l&apos;administrateur</h2>
            <p className="mb-3 text-xs text-muted">
              Lecture seule, 30 minutes maximum. Toute modification est refusée pendant la session. Tracé dans le journal.
            </p>
            {c.archived || c.suspended ? (
              <p className="text-sm text-muted">Indisponible : l&apos;entreprise est {c.archived ? "archivée" : "suspendue"}.</p>
            ) : (
              <ConsoleForm action={startViewAsAction} submitLabel="Ouvrir la session en lecture seule" hidden={hidden} />
            )}
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-semibold">Informations légales et contact</h2>
            <ConsoleForm action={updateCompanyLegalAction} submitLabel="Enregistrer" hidden={hidden}>
              <Field label="Nom affiché"><input name="orgName" defaultValue={c.name} className={inputClass} /></Field>
              <Field label="Raison sociale"><input name="legalName" defaultValue={c.legal.legalName ?? ""} className={inputClass} /></Field>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="NINEA"><input name="ninea" defaultValue={c.legal.ninea ?? ""} className={inputClass} /></Field>
                <Field label="RCCM"><input name="rccm" defaultValue={c.legal.rccm ?? ""} className={inputClass} /></Field>
              </div>
              <Field label="Adresse"><input name="address" defaultValue={c.legal.address ?? ""} className={inputClass} /></Field>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Téléphone"><input name="contactPhone" defaultValue={c.legal.contactPhone ?? ""} className={inputClass} /></Field>
                <Field label="E-mail de contact"><input name="contactEmail" type="email" defaultValue={c.legal.contactEmail ?? ""} className={inputClass} /></Field>
              </div>
              <Field label="Secteur"><input name="sector" defaultValue={c.legal.sector ?? ""} className={inputClass} /></Field>
            </ConsoleForm>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-2 font-semibold">Suspension</h2>
            {c.suspended ? (
              <ConsoleForm action={reactivateCompanyAction} submitLabel="Réactiver l'entreprise" hidden={hidden} />
            ) : (
              <ConsoleForm action={suspendCompanyAction} submitLabel="Suspendre l'entreprise" hidden={hidden} danger>
                <p className="text-sm">Pour suspendre, saisissez le nom exact : <strong>{c.name}</strong></p>
                <input name="confirmation" required className={inputClass} />
              </ConsoleForm>
            )}
          </section>

          <section className="rounded-2xl border border-red-200 bg-surface p-4">
            <h2 className="mb-2 font-semibold">Archivage</h2>
            {c.archived ? (
              <div className="space-y-4">
                <p className="text-sm text-muted">Archivée le {fmt(c.deletedAt)}. Restaurer rend l&apos;accès à nouveau possible.</p>
                <ConsoleForm action={restoreCompanyAction} submitLabel="Restaurer l'entreprise" hidden={hidden} />
                <div className="border-t border-border pt-4">
                  <p className="text-sm">
                    Purge définitive possible 30 jours après l&apos;archivage. Elle supprime aussi le journal de cette entreprise.
                    Saisissez exactement : <strong>SUPPRIMER {c.name}</strong>
                  </p>
                  <ConsoleForm action={purgeCompanyAction} submitLabel="Purger définitivement" hidden={hidden} danger>
                    <input name="confirmation" required className={inputClass} />
                  </ConsoleForm>
                </div>
              </div>
            ) : (
              <ConsoleForm action={archiveCompanyAction} submitLabel="Archiver l'entreprise" hidden={hidden} danger>
                <p className="text-sm">Archivage réversible. Saisissez le nom exact : <strong>{c.name}</strong></p>
                <input name="confirmation" required className={inputClass} />
              </ConsoleForm>
            )}
          </section>
        </div>
      )}

      {tab === "utilisateurs" && (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Administrateurs</p><p className="font-semibold">{c.team.admins}</p></div>
          <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Responsables</p><p className="font-semibold">{c.team.responsables}</p></div>
          <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Employés actifs</p><p className="font-semibold">{c.team.activeEmployees}</p></div>
          <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Équipes</p><p className="font-semibold">{c.team.teams}</p></div>
          <p className="col-span-2 text-sm text-muted md:col-span-4">
            Administrateur principal : {c.adminEmail}. Les coordonnées des employés ne sont pas affichées ici.
            <br />Conditions acceptées : {c.adminTerms.version ? `version ${c.adminTerms.version}, le ${fmt(c.adminTerms.acceptedAt)}` : "pas encore acceptées"}.
          </p>
        </section>
      )}

      {tab === "sites" && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <p className="mb-3 text-sm text-muted">
            {c.siteCount}{sub ? ` / ${PLANS[sub.plan].maxSites ?? sub.customMaxSites ?? "∞"} sites` : ""}
          </p>
          <ul className="space-y-2 text-sm">
            {c.sites.map((s) => (
              <li key={s.id} className="rounded-xl border border-border p-3">
                <p className="font-medium">{s.name} {!s.active && <span className="text-xs text-red-700">(désactivé)</span>}</p>
                <p className="text-muted">{s.address ?? "Adresse non renseignée"} · rayon {s.radiusMeters} m</p>
              </li>
            ))}
            {c.sites.length === 0 && <li className="text-muted">Aucun site.</li>}
          </ul>
        </section>
      )}

      {tab === "abonnement" && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-surface p-4 text-sm">
            <h2 className="mb-2 font-semibold">État actuel</h2>
            {sub ? (
              <div className="grid gap-1 md:grid-cols-2">
                <p><span className="text-muted">Formule :</span> {sub.plan}</p>
                <p><span className="text-muted">Statut :</span> {sub.status}{c.access.limited ? " · accès très limité" : ""}</p>
                <p><span className="text-muted">Cycle :</span> {sub.billingCycle === "ANNUEL" ? "Annuel" : "Mensuel"}</p>
                <p><span className="text-muted">Prix appliqué :</span> {sub.priceApplied.toLocaleString("fr-FR")} FCFA</p>
                <p><span className="text-muted">Offre fondateurs :</span> {sub.isFounderOffer ? `oui, jusqu'au ${fmt(sub.founderOfferEndDate)}` : "non"}</p>
                <p><span className="text-muted">Fin d&apos;essai :</span> {fmt(sub.trialEndDate)}</p>
                <p><span className="text-muted">Période en cours :</span> {fmt(sub.currentPeriodStart)} → {fmt(sub.currentPeriodEnd)}</p>
                <p><span className="text-muted">Limites :</span> {c.access.maxEmployees ?? "∞"} employés, {c.access.maxSites ?? "∞"} sites</p>
              </div>
            ) : (
              <p className="text-muted">Aucun abonnement. L&apos;entreprise garde son accès d&apos;origine tant que la formule n&apos;est pas configurée.</p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-semibold">Changer la formule</h2>
            <ConsoleForm action={setSubscriptionAction} submitLabel="Appliquer la formule" hidden={hidden}>
              <Field label="Formule">
                <select name="plan" defaultValue={sub?.plan ?? "BASIC"} className={inputClass}>
                  {PLAN_CODES.map((code) => (
                    <option key={code} value={code}>
                      {PLANS[code].label}{PLANS[code].monthlyPrice ? ` — ${PLANS[code].monthlyPrice?.toLocaleString("fr-FR")} FCFA / mois` : " — sur devis"}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Cycle">
                <select name="cycle" defaultValue={sub?.billingCycle ?? "MENSUEL"} className={inputClass}>
                  <option value="MENSUEL">Mensuel</option>
                  <option value="ANNUEL">Annuel (10 mois payés)</option>
                </select>
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="founder" defaultChecked={sub?.isFounderOffer ?? false} /> Offre fondateurs (−30 % pendant 12 mois, mensuel)
              </label>
              <p className="text-xs text-muted">Formule Entreprise uniquement :</p>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Prix négocié (FCFA / mois)"><input name="customPrice" type="number" min="1" defaultValue={sub?.plan === "ENTREPRISE" ? sub.priceApplied : ""} className={inputClass} /></Field>
                <Field label="Employés max"><input name="customMaxEmployees" type="number" min="1" defaultValue={sub?.customMaxEmployees ?? ""} className={inputClass} /></Field>
                <Field label="Sites max"><input name="customMaxSites" type="number" min="1" defaultValue={sub?.customMaxSites ?? ""} className={inputClass} /></Field>
              </div>
            </ConsoleForm>
          </section>

          {sub && (
            <section className="rounded-2xl border border-border bg-surface p-4">
              <h2 className="mb-1 font-semibold">Code promo</h2>
              <p className="mb-3 text-xs text-muted">{sub.promoCode ? `Code ${sub.promoCode} appliqué jusqu'au ${fmt(sub.promoEndsAt)}.` : "Aucun code appliqué."}</p>
              <ConsoleForm action={applyPromoAction} submitLabel="Appliquer le code" hidden={hidden}>
                <Field label="Code"><input name="code" required className={inputClass} /></Field>
              </ConsoleForm>
            </section>
          )}

          {sub && (
            <section className="rounded-2xl border border-border bg-surface p-4">
              <h2 className="mb-3 font-semibold">Prolonger l&apos;essai</h2>
              <ConsoleForm action={extendTrialAction} submitLabel="Prolonger" hidden={hidden}>
                <Field label="Durée">
                  <select name="days" defaultValue="7" className={inputClass}>
                    <option value="7">7 jours</option>
                    <option value="15">15 jours</option>
                    <option value="30">30 jours</option>
                  </select>
                </Field>
              </ConsoleForm>
            </section>
          )}

          {sub && (
            <section className="rounded-2xl border border-border bg-surface p-4">
              <h2 className="mb-3 font-semibold">Enregistrer un paiement</h2>
              <p className="mb-3 text-xs text-muted">
                Le paiement prolonge la période d&apos;un mois (ou d&apos;un an en annuel) et génère la facture.
                Montant indicatif pour ce cycle : {(sub.plan === "ENTREPRISE" ? sub.priceApplied : priceFor(sub.plan, { cycle: sub.billingCycle, founder: sub.isFounderOffer })).toLocaleString("fr-FR")} FCFA.
              </p>
              <ConsoleForm action={recordPaymentAction} submitLabel="Enregistrer le paiement" hidden={hidden}>
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="Montant (FCFA) *"><input name="amount" type="number" min="1" required className={inputClass} /></Field>
                  <Field label="Mode *">
                    <select name="method" className={inputClass}>
                      {Object.entries(PAYMENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </Field>
                  <Field label="Référence"><input name="reference" className={inputClass} /></Field>
                </div>
              </ConsoleForm>
            </section>
          )}

          {sub && (
            <section className="rounded-2xl border border-border bg-surface p-4">
              <h2 className="mb-3 font-semibold">Paiements et factures</h2>
              {c.payments.length === 0 ? (
                <p className="text-sm text-muted">Aucun paiement enregistré.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted">
                    <tr><th className="py-1">Facture</th><th>Payé le</th><th>Montant</th><th>Mode</th><th>Période</th><th /></tr>
                  </thead>
                  <tbody>
                    {c.payments.map((p) => (
                      <tr key={p.id} className="border-t border-border">
                        <td className="py-2 font-mono text-xs">{p.invoiceNumber ? formatInvoiceNumber(p.paidAt.getFullYear(), p.invoiceNumber) : "—"}</td>
                        <td>{fmt(p.paidAt)}</td>
                        <td>{p.amount.toLocaleString("fr-FR")} FCFA</td>
                        <td>{PAYMENT_LABELS[p.method] ?? p.method}</td>
                        <td>{fmt(p.periodCoveredStart)} → {fmt(p.periodCoveredEnd)}</td>
                        <td>
                          {p.invoiceNumber && (
                            <a href={`/api/console/factures/${p.id}`} className="text-navy-800 underline">PDF</a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-1 font-semibold">Dérogations de limite</h2>
            <p className="mb-3 text-xs text-muted">
              Employés ou sites en plus, pour une durée limitée. Actives maintenant : {c.access.maxEmployees ?? "∞"} employés, {c.access.maxSites ?? "∞"} sites au total.
            </p>
            <ConsoleForm action={grantDerogationAction} submitLabel="Accorder la dérogation" hidden={hidden}>
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Employés en plus"><input name="extraEmployees" type="number" min="0" defaultValue="0" className={inputClass} /></Field>
                <Field label="Sites en plus"><input name="extraSites" type="number" min="0" defaultValue="0" className={inputClass} /></Field>
                <Field label="Durée (jours)"><input name="days" type="number" min="1" max="90" defaultValue="30" required className={inputClass} /></Field>
                <Field label="Raison *"><input name="reason" required minLength={5} className={inputClass} /></Field>
              </div>
            </ConsoleForm>
            <ul className="mt-4 divide-y divide-border text-sm">
              {c.derogations.map((d) => {
                const active = d.expiresAt > new Date();
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      +{d.extraEmployees} employé(s), +{d.extraSites} site(s) · jusqu&apos;au {fmt(d.expiresAt)} · {d.reason}
                      {!active && <span className="ml-2 text-xs text-muted">(terminée)</span>}
                    </span>
                    {active && (
                      <ConsoleForm action={revokeDerogationAction} submitLabel="Mettre fin" hidden={{ ...hidden, id: d.id }} danger />
                    )}
                  </li>
                );
              })}
              {c.derogations.length === 0 && <li className="text-muted">Aucune dérogation.</li>}
            </ul>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-1 font-semibold">Modules</h2>
            <p className="mb-3 text-xs text-muted">Désactivé par défaut. Un module désactivé est refusé côté serveur.</p>
            <ul className="space-y-3 text-sm">
              {c.features.map((f) => (
                <li key={f.key}>
                  <ConsoleForm action={setFeatureAction} submitLabel={f.enabled ? "Désactiver" : "Activer"} hidden={{ ...hidden, feature: f.key, enabled: f.enabled ? "off" : "on" }}>
                    <p>
                      <span className="font-medium">{f.key}</span> ·{" "}
                      <span className={f.enabled ? "text-green-700" : "text-muted"}>{f.enabled ? "activé" : "désactivé"}</span>
                    </p>
                  </ConsoleForm>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {tab === "activite" && (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Pointages (7 j)</p><p className="font-semibold">{c.activity.punches7}</p></div>
          <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Pointages (30 j)</p><p className="font-semibold">{c.activity.punches30}</p></div>
          <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Dernier pointage</p><p className="font-semibold">{c.activity.lastPunch ? c.activity.lastPunch.toLocaleString("fr-FR") : "aucun"}</p></div>
          <p className="col-span-2 text-sm text-muted md:col-span-3">
            Score de santé sur 30 jours (vert 70 et plus, orange 40 à 69, rouge moins de 40).
            {healthHistory.length === 0 ? (
              <span className="block pt-2">Pas encore de score pour cette entreprise.</span>
            ) : (
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="mt-3 h-32 w-full" role="img" aria-label="Score de santé sur 30 jours">
                <polyline fill="none" strokeWidth="1.5" className="stroke-navy-700" points={healthHistory.map((h, i) => `${(i / Math.max(1, healthHistory.length - 1)) * 100},${40 - (h.score / 100) * 38}`).join(" ")} />
              </svg>
            )}
          </p>
        </section>
      )}

      {tab === "activite" && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <h2 className="mb-3 font-semibold">Chronologie</h2>
          <ul className="divide-y divide-border text-sm">
            {timeline.map((e, i) => (
              <li key={i} className="flex justify-between gap-3 py-2">
                <span>{e.label}</span>
                <span className="shrink-0 text-xs text-muted">{e.at.toLocaleString("fr-FR", { timeZone: "UTC" })}</span>
              </li>
            ))}
            {timeline.length === 0 && <li className="py-2 text-muted">Aucun événement.</li>}
          </ul>
        </section>
      )}

      {tab === "notes" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-semibold">Ajouter une note</h2>
            <ConsoleForm action={addCompanyNoteAction} submitLabel="Ajouter la note" hidden={hidden}>
              <textarea name="body" required maxLength={2000} rows={3} className={inputClass} />
            </ConsoleForm>
          </section>
          <ul className="space-y-2">
            {c.notes.map((n) => (
              <li key={n.id} className="rounded-2xl border border-border bg-surface p-4 text-sm">
                <p className="whitespace-pre-line">{n.body}</p>
                <p className="mt-2 text-xs text-muted">{n.createdAt.toLocaleString("fr-FR")}</p>
              </li>
            ))}
            {c.notes.length === 0 && <li className="text-sm text-muted">Aucune note.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
