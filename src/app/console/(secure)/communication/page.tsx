import { prisma } from "@/lib/prisma";
import { createAnnouncementAction, endAnnouncementAction } from "@/app/actions/console-ops";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

function fmt(d: Date) {
  return d.toLocaleString("fr-FR");
}

export default async function CommunicationPage() {
  const now = new Date();
  const announcements = await prisma.announcement.findMany({
    orderBy: { startsAt: "desc" },
    take: 30,
    select: { id: true, message: true, startsAt: true, endsAt: true, orgIds: true },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Communication</h1>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Nouvelle bannière</h2>
        <p className="mb-3 text-xs text-muted">
          Affichée en haut de l&apos;application pendant la période. Sans identifiants, elle est visible par toutes les entreprises.
        </p>
        <ConsoleForm action={createAnnouncementAction} submitLabel="Publier la bannière">
          <Field label="Message (300 caractères maximum)">
            <textarea name="message" required maxLength={300} rows={2} className={inputClass} />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Début">
              <input name="startsAt" type="datetime-local" required defaultValue={now.toISOString().slice(0, 16)} className={inputClass} />
            </Field>
            <Field label="Fin">
              <input name="endsAt" type="datetime-local" required className={inputClass} />
            </Field>
          </div>
          <Field label="Identifiants d'entreprises ciblées (vide = toutes)">
            <textarea name="orgIds" rows={2} placeholder="Un identifiant par ligne, ou séparés par des virgules" className={inputClass} />
          </Field>
        </ConsoleForm>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Bannières</h2>
        <ul className="divide-y divide-border text-sm">
          {announcements.map((a) => {
            const active = a.startsAt <= now && a.endsAt > now;
            const upcoming = a.startsAt > now;
            return (
              <li key={a.id} className="space-y-2 py-3">
                <p className="font-medium">{a.message}</p>
                <p className="text-xs text-muted">
                  {fmt(a.startsAt)} → {fmt(a.endsAt)} · {a.orgIds.length === 0 ? "toutes les entreprises" : `${a.orgIds.length} entreprise(s)`}
                  {" · "}
                  {active ? "en cours" : upcoming ? "à venir" : "terminée"}
                </p>
                {active && (
                  <ConsoleForm action={endAnnouncementAction} submitLabel="Terminer maintenant" hidden={{ id: a.id }} danger />
                )}
              </li>
            );
          })}
          {announcements.length === 0 && <li className="text-muted">Aucune bannière.</li>}
        </ul>
      </section>
    </div>
  );
}
