import { notFound } from "next/navigation";
import { requireConsoleUser } from "@/lib/console/guard";
import { getConsoleSettings } from "@/lib/console/settings";
import { prisma } from "@/lib/prisma";
import { saveConsoleSettingsAction } from "@/app/actions/console-settings";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

export default async function ReglagesPage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const s = await getConsoleSettings();
  const highlightRow = await prisma.platformSetting.findUnique({ where: { key: "investorHighlights" } });
  const highlightsText = typeof highlightRow?.value === "string" ? highlightRow.value : "";
  const alertRow = await prisma.platformSetting.findUnique({ where: { key: "alertPrefs" } });
  const alertPrefs = { channel: "email", enabled: [] as string[], ...((alertRow?.value ?? {}) as object) } as { channel: string; enabled: string[] };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-xl font-bold">Réglages de la console</h1>
      <ConsoleForm action={saveConsoleSettingsAction} submitLabel="Enregistrer les réglages">
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <h2 className="font-semibold">Résumé quotidien (7 h, heure de Dakar)</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={s.summary.enabled} /> Envoyer le résumé chaque jour</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="weekly" defaultChecked={s.summary.weekly} /> Le lundi, envoyer le résumé hebdomadaire à la place</label>
          <Field label="Canal">
            <select name="channel" defaultValue={s.summary.channel} className={inputClass}>
              <option value="email">E-mail</option>
              <option value="whatsapp">WhatsApp (texte préparé, envoi non disponible)</option>
            </select>
          </Field>
          <Field label="Adresse de réception (vide = adresse par défaut)"><input name="email" type="email" defaultValue={s.summary.email ?? ""} className={inputClass} /></Field>
        </section>

        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <h2 className="font-semibold">Centre d&apos;alertes</h2>
          <p className="text-xs text-muted">Choisissez les alertes à recevoir. Le canal « push » est enregistré mais son envoi n&apos;est pas encore branché.</p>
          {[["nouveau_client", "Nouveau client"], ["paiement", "Paiement reçu"], ["client_rouge", "Client passé au rouge"], ["incident_critique", "Incident critique"], ["connexion_inconnue", "Connexion inconnue à la console"]].map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={"alert_" + k} defaultChecked={alertPrefs.enabled.includes(k)} /> {label}</label>
          ))}
          <Field label="Canal">
            <select name="alertChannel" defaultValue={alertPrefs.channel} className={inputClass}>
              <option value="push">Notification push (à brancher)</option>
              <option value="email">E-mail</option>
              <option value="resume">Résumé quotidien seulement</option>
            </select>
          </Field>
        </section>

        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <h2 className="font-semibold">Faits marquants (fiche investisseur)</h2>
          <p className="text-xs text-muted">Texte libre, sans nom de personne. Repris dans la fiche PDF du mois.</p>
          <Field label="Faits marquants"><textarea name="investorHighlights" rows={4} defaultValue={highlightsText} className={inputClass} /></Field>
        </section>

        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <h2 className="font-semibold">Taux de change</h2>
          <p className="text-xs text-muted">EUR est fixe à 655,957 FCFA. Le taux USD se règle ici.</p>
          <Field label="1 USD en FCFA"><input name="usd" type="number" min="1" step="any" defaultValue={s.fx.USD} className={inputClass} /></Field>
        </section>

        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <h2 className="font-semibold">TVA sur les factures</h2>
          <p className="text-xs text-muted">Désactivée par défaut, à activer selon le régime fiscal.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="taxEnabled" defaultChecked={s.tax.enabled} /> Appliquer la TVA</label>
          <Field label="Taux (%)"><input name="taxRate" type="number" min="0" max="100" step="any" defaultValue={s.tax.ratePercent} className={inputClass} /></Field>
        </section>
      </ConsoleForm>
    </div>
  );
}
